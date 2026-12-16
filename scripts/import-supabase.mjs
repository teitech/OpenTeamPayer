// Übernimmt alle Daten aus einer bisherigen TeamPayer-Datenbank auf Supabase (oder einer daraus
// wiederhergestellten Sicherung) in eine OpenTeamPayer-Datenbank. Die Zieldatenbank wird dabei GELEERT.
// Konten (auth.users) werden mit denselben IDs und Passwort-Hashes nach app_users übernommen,
// d. h. alle bisherigen Passwörter funktionieren weiter.
//
// Aufruf: SOURCE_DATABASE_URL=postgres://… node --env-file=.env scripts/import-supabase.mjs --ja-ziel-leeren
// Voraussetzungen: Ziel ist migriert (scripts/migrate.mjs), Ziel-Rolle ist Superuser (Trigger werden kurz umgangen).
// Die Quelle wird nur gelesen.
import postgres from "postgres";

const SKIP = new Set(["schema_migrations", "app_users", "sessions", "password_resets", "login_attempts"]);
const src = process.env.SOURCE_DATABASE_URL;
const dst = process.env.DATABASE_URL;
if (!src || !dst) {
  console.error("SOURCE_DATABASE_URL und DATABASE_URL müssen gesetzt sein.");
  process.exit(1);
}
if (!process.argv.includes("--ja-ziel-leeren")) {
  console.error("Achtung: Die Zieldatenbank wird vollständig geleert. Zum Bestätigen --ja-ziel-leeren anhängen.");
  process.exit(1);
}

const S = postgres(src, { max: 1, onnotice: () => {} });
const D = postgres(dst, { max: 1, onnotice: () => {} });

async function columns(sql, table) {
  const rows = await sql`select column_name from information_schema.columns
    where table_schema = 'public' and table_name = ${table} and is_generated = 'NEVER' order by ordinal_position`;
  return rows.map((r) => r.column_name);
}

try {
  const targetTables = (await D`select tablename from pg_tables where schemaname = 'public' order by tablename`)
    .map((r) => r.tablename)
    .filter((t) => !SKIP.has(t));
  const sourceTables = new Set((await S`select tablename from pg_tables where schemaname = 'public'`).map((r) => r.tablename));
  const users = await S`select id, email, encrypted_password, banned_until, created_at from auth.users`;

  const report = [];
  await D.begin(async (tx) => {
    // Unveränderlichkeits-Trigger und Fremdschlüssel während des Kopierens umgehen (nur in dieser Transaktion).
    await tx`set local session_replication_role = replica`;
    const all = ["app_users", "sessions", "password_resets", "login_attempts", ...targetTables];
    await tx.unsafe(`truncate ${all.map((t) => `public."${t}"`).join(", ")} cascade`);

    for (const u of users) {
      await tx`insert into public.app_users (id, email, password_hash, banned_until, created_at)
        values (${u.id}, ${u.email ?? u.id + "@invalid"}, ${u.encrypted_password || null}, ${u.banned_until}, ${u.created_at})`;
    }
    report.push(["app_users (aus auth.users)", users.length]);

    for (const t of targetTables) {
      if (!sourceTables.has(t)) {
        report.push([t, "fehlt in Quelle"]);
        continue;
      }
      const srcCols = new Set(await columns(S, t));
      const cols = (await columns(tx, t)).filter((c) => srcCols.has(c));
      const rows = await S.unsafe(`select ${cols.map((c) => `"${c}"`).join(", ")} from public."${t}"`);
      for (let i = 0; i < rows.length; i += 500) {
        await tx`insert into ${tx("public." + t)} ${tx(rows.slice(i, i + 500), cols)}`;
      }
      report.push([t, rows.length]);
    }
    // Identity-/Serial-Zähler nachziehen
    const seqs = await tx`select table_name, column_name from information_schema.columns
      where table_schema = 'public' and (is_identity = 'YES' or column_default like 'nextval%')`;
    for (const s of seqs) {
      await tx.unsafe(`select setval(pg_get_serial_sequence('public."${s.table_name}"', '${s.column_name}'),
        coalesce((select max("${s.column_name}") from public."${s.table_name}"), 0) + 1, false)`);
    }
  });
  for (const [t, n] of report) console.log(String(n).padStart(6), t);
  console.log("Import abgeschlossen.");
} catch (e) {
  console.error("Import fehlgeschlagen:", e.message);
  process.exitCode = 1;
} finally {
  await S.end();
  await D.end();
}
