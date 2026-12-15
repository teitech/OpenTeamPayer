import "server-only";
import postgres from "postgres";
import { getSessionUserId } from "./session";

/**
 * Datenbankzugriff (reines Postgres über postgres.js, Verbindung aus DATABASE_URL).
 *
 * - `createAdminClient()` arbeitet mit den Rechten der App-Datenbankrolle (umgeht RLS) wie früher der
 *   Service-Role-Client. Rechte daher immer vorher mit requireUser/requireStaff/requireAdmin prüfen.
 * - `createClient()` arbeitet als angemeldete Person: jede Abfrage läuft in einer eigenen Transaktion mit
 *   `set local role authenticated` und `request.jwt.claims = {"sub": <id>}`. Damit greifen RLS-Policies,
 *   auth.uid(), my_role() und is_staff() genau wie früher auf Supabase.
 *
 * Beide liefern einen kleinen Abfrage-Baukasten mit derselben Form wie bisher
 * (`from(t).select(...).eq(...)`, `rpc(fn, args)`, Ergebnis `{ data, error, count }`).
 * Alle Werte gehen als Parameter an Postgres; Tabellen- und Spaltennamen werden geprüft und maskiert.
 */

type Sql = postgres.Sql;
type Tx = postgres.TransactionSql;
type Runner = <T>(fn: (sql: Sql | Tx) => Promise<T>) => Promise<T>;

const g = globalThis as unknown as { __tpSql?: Sql };

function parseTimestamp(v: string) {
  if (v === "infinity") return "9999-12-31T23:59:59.999Z";
  if (v === "-infinity") return "0001-01-01T00:00:00.000Z";
  return new Date(v.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")).toISOString();
}

export function sql(): Sql {
  if (!g.__tpSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL ist nicht gesetzt.");
    g.__tpSql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
      onnotice: () => {},
      // Wie auf Supabase rechnet die Datenbank in UTC; Berliner Zeit behandelt die App selbst (eventtime.ts).
      connection: { TimeZone: "UTC" },
      transform: { undefined: null },
      types: {
        // Wie früher über die Supabase-API: Datum als "YYYY-MM-DD", Zeitstempel als ISO-Text, numeric als Zahl
        date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
        timestamp: { to: 1184, from: [1114, 1184], serialize: (x: unknown) => (x instanceof Date ? x.toISOString() : String(x)), parse: parseTimestamp },
        numeric: { to: 1700, from: [1700], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
        bigint: { to: 20, from: [20], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
      },
    });
  }
  return g.__tpSql;
}

/** Führt fn in einer Transaktion als die angegebene Person aus (RLS und auth.uid() greifen). */
export async function asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await sql().begin(async (tx) => {
    await tx`set local role authenticated`;
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`;
    return fn(tx);
  })) as T;
}

export type DbError = { message: string; code?: string };
export type DbResult<T = any> = { data: T; error: DbError | null; count: number | null };

const IDENT = /^[a-z_][a-z0-9_]*$/;
function ident(name: string): string {
  const n = name.trim();
  if (!IDENT.test(n)) throw new Error(`Ungültiger Name: ${name}`);
  return `"${n}"`;
}
function columnList(cols: string): string {
  const c = cols.trim();
  if (c === "*" || c === "") return "*";
  return c.split(",").map(ident).join(", ");
}
function toError(e: unknown): DbError {
  const err = e as { message?: string; code?: string };
  return { message: err?.message ?? String(e), code: err?.code };
}

/** Primärschlüssel einer Tabelle (für upsert ohne onConflict), zwischengespeichert. */
const pkCache = new Map<string, string[]>();
async function primaryKey(run: Runner, table: string): Promise<string[]> {
  const hit = pkCache.get(table);
  if (hit) return hit;
  const rows = await run((s) => s`
    select a.attname from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = ${"public." + table}::regclass and i.indisprimary`);
  const cols = rows.map((r) => r.attname as string);
  pkCache.set(table, cols);
  return cols;
}

/** Gibt eine Funktion eine Menge zurück (setof/table)? Zwischengespeichert. */
const setofCache = new Map<string, boolean>();
async function returnsSet(run: Runner, fn: string): Promise<boolean> {
  const hit = setofCache.get(fn);
  if (hit !== undefined) return hit;
  const rows = await run((s) => s`select bool_or(proretset) as s from pg_proc where proname = ${fn} and pronamespace = 'public'::regnamespace`);
  const r = Boolean(rows[0]?.s);
  setofCache.set(fn, r);
  return r;
}

type Filter = { col: string; op: "=" | "<>" | ">" | ">=" | "<" | "<=" | "in" | "is"; value: unknown };
type Mode = "select" | "insert" | "update" | "upsert" | "delete";

class Query<T = any[]> implements PromiseLike<DbResult<T>> {
  private mode: Mode = "select";
  private cols = "*";
  private returning: string | null = null;
  private countExact = false;
  private headOnly = false;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private max: number | null = null;
  private one: "single" | "maybe" | null = null;
  private payload: Record<string, unknown>[] = [];
  private conflict: string | null = null;
  private ignoreDup = false;

  constructor(private run: Runner, private table: string) {
    ident(table);
  }

  select(cols = "*", opts?: { count?: "exact"; head?: boolean }) {
    if (this.mode === "select") {
      this.cols = cols;
      this.countExact = opts?.count === "exact";
      this.headOnly = Boolean(opts?.head);
    } else {
      this.returning = cols;
    }
    return this;
  }
  insert(rows: Record<string, unknown> | Record<string, unknown>[]) {
    this.mode = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }
  upsert(rows: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.mode = "upsert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.conflict = opts?.onConflict ?? null;
    this.ignoreDup = Boolean(opts?.ignoreDuplicates);
    return this;
  }
  update(values: Record<string, unknown>) {
    this.mode = "update";
    this.payload = [values];
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  private f(col: string, op: Filter["op"], value: unknown) {
    ident(col);
    this.filters.push({ col, op, value });
    return this;
  }
  eq(col: string, v: unknown) { return this.f(col, "=", v); }
  neq(col: string, v: unknown) { return this.f(col, "<>", v); }
  gt(col: string, v: unknown) { return this.f(col, ">", v); }
  gte(col: string, v: unknown) { return this.f(col, ">=", v); }
  lt(col: string, v: unknown) { return this.f(col, "<", v); }
  lte(col: string, v: unknown) { return this.f(col, "<=", v); }
  in(col: string, v: readonly unknown[]) { return this.f(col, "in", v); }
  is(col: string, v: null | boolean) { return this.f(col, "is", v); }
  order(col: string, opts?: { ascending?: boolean }) {
    ident(col);
    this.orders.push({ col, asc: opts?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.max = Math.max(0, Math.floor(n));
    return this;
  }
  single() {
    this.one = "single";
    return this as unknown as Query<any>;
  }
  maybeSingle() {
    this.one = "maybe";
    return this as unknown as Query<any>;
  }

  private where(params: unknown[]): string {
    if (this.filters.length === 0) return "";
    const parts = this.filters.map(({ col, op, value }) => {
      if (op === "is") {
        if (value === null) return `${ident(col)} is null`;
        return `${ident(col)} is ${value ? "true" : "false"}`;
      }
      if (op === "in") {
        const list = value as unknown[];
        if (list.length === 0) return "false";
        const ph = list.map((v) => (params.push(v), `$${params.length}`));
        return `${ident(col)} in (${ph.join(", ")})`;
      }
      params.push(value);
      return `${ident(col)} ${op} $${params.length}`;
    });
    return " where " + parts.join(" and ");
  }

  private async exec(): Promise<DbResult<T>> {
    const t = `public.${ident(this.table)}`;
    const params: unknown[] = [];
    let text: string;
    let countText: string | null = null;

    if (this.mode === "select") {
      const w = this.where(params);
      if (this.countExact) countText = `select count(*)::int as n from ${t}${w}`;
      const ord = this.orders.length ? " order by " + this.orders.map((o) => `${ident(o.col)} ${o.asc ? "asc" : "desc"}`).join(", ") : "";
      const lim = this.max !== null ? ` limit ${this.max}` : this.one ? " limit 2" : "";
      text = `select ${columnList(this.cols)} from ${t}${w}${ord}${lim}`;
    } else if (this.mode === "delete") {
      text = `delete from ${t}${this.where(params)}`;
      if (this.returning !== null) text += ` returning ${columnList(this.returning)}`;
    } else if (this.mode === "update") {
      const values = this.payload[0];
      const sets = Object.keys(values).map((k) => (params.push(values[k]), `${ident(k)} = $${params.length}`));
      if (sets.length === 0) return { data: null as T, error: null, count: null };
      text = `update ${t} set ${sets.join(", ")}${this.where(params)}`;
      if (this.returning !== null) text += ` returning ${columnList(this.returning)}`;
    } else {
      if (this.payload.length === 0) return { data: [] as T, error: null, count: null };
      const keys = [...new Set(this.payload.flatMap((r) => Object.keys(r)))];
      const rows = this.payload.map((r) => "(" + keys.map((k) => (params.push(r[k] === undefined ? null : r[k]), `$${params.length}`)).join(", ") + ")");
      text = `insert into ${t} (${keys.map(ident).join(", ")}) values ${rows.join(", ")}`;
      if (this.mode === "upsert") {
        const target = this.conflict ? this.conflict.split(",").map((c) => c.trim()) : await primaryKey(this.run, this.table);
        const upd = keys.filter((k) => !target.includes(k));
        text += ` on conflict (${target.map(ident).join(", ")}) ` +
          (this.ignoreDup || upd.length === 0 ? "do nothing" : "do update set " + upd.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", "));
      }
      if (this.returning !== null) text += ` returning ${columnList(this.returning)}`;
    }

    try {
      const { rows, count } = await this.run(async (s) => {
        const rows = this.headOnly ? [] : await s.unsafe(text, params as never[]);
        const count = countText ? Number((await s.unsafe(countText, params as never[]))[0].n) : null;
        return { rows: [...rows] as Record<string, unknown>[], count };
      });
      const wantsRows = this.mode === "select" || this.returning !== null;
      if (!wantsRows) return { data: null as T, error: null, count };
      if (this.one) {
        if (rows.length > 1) return { data: null as T, error: { message: "Mehr als eine Zeile gefunden." }, count };
        if (rows.length === 0) {
          return this.one === "single"
            ? { data: null as T, error: { message: "Keine Zeile gefunden.", code: "PGRST116" }, count }
            : { data: null as T, error: null, count };
        }
        return { data: rows[0] as T, error: null, count };
      }
      return { data: rows as T, error: null, count };
    } catch (e) {
      return { data: null as T, error: toError(e), count: null };
    }
  }

  then<A = DbResult<T>, B = never>(ok?: ((v: DbResult<T>) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.exec().then(ok, fail);
  }
}

class Client {
  constructor(private run: Runner) {}
  from<T = any>(table: string) {
    return new Query<T[]>(this.run, table);
  }
  async rpc<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<DbResult<T>> {
    try {
      ident(fn);
      const keys = Object.keys(args);
      keys.forEach(ident);
      const params = keys.map((k) => args[k] ?? null);
      const call = `public.${ident(fn)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(", ")})`;
      const set = await returnsSet(this.run, fn);
      const rows = await this.run((s) => s.unsafe(set ? `select * from ${call}` : `select ${call} as v`, params as never[]));
      return { data: (set ? [...rows] : rows[0]?.v ?? null) as T, error: null, count: null };
    } catch (e) {
      return { data: null as T, error: toError(e), count: null };
    }
  }
}

export type DbClient = Client;

/** Zugriff mit den Rechten der App (umgeht RLS). Nur serverseitig und nach Rechteprüfung verwenden. */
export function createAdminClient(): Client {
  return new Client((fn) => fn(sql()));
}

/** Zugriff als angemeldete Person (RLS greift). Ohne Sitzung: Rolle "authenticated" ohne Kennung, sieht nichts Persönliches. */
export async function createClient(): Promise<Client> {
  const userId = (await getSessionUserId()) ?? "00000000-0000-0000-0000-000000000000";
  return new Client((fn) => asUser(userId, (tx) => fn(tx)));
}
