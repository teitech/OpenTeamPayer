import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sql } from "./db";
import { clientIp, THROTTLE_WINDOW_MIN, throttleState } from "./throttle";

/**
 * Eigene Anmeldung: Konten in app_users (bcrypt, kompatibel zu den bisherigen Supabase-Hashes),
 * Sitzungen in sessions. Im Cookie steht nur ein zufälliges Token, in der Datenbank nur dessen SHA-256.
 */

export const SESSION_COOKIE = "tp_session";
export const SESSION_DAYS = 30;
const BCRYPT_COST = 12;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const secureCookies = () => (process.env.APP_URL ?? "").startsWith("https://");

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, BCRYPT_COST);
}

/** Vergleicht immer gegen einen Hash (auch bei unbekannter Adresse), damit die Laufzeit nichts verrät. */
let dummyHash: string | null = null;
export async function verifyPassword(pw: string, hash: string | null | undefined): Promise<boolean> {
  dummyHash ??= await bcrypt.hash("kein-konto", BCRYPT_COST);
  const ok = await bcrypt.compare(pw, hash || dummyHash);
  return Boolean(hash) && ok;
}

async function clientInfo() {
  const h = await headers();
  const ip = clientIp(h.get("x-forwarded-for")) || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

/** Neue Sitzung anlegen und Cookie setzen (nur in Server Actions/Route Handlers). */
export async function createSession(userId: string): Promise<void> {
  const token = newToken();
  const { ip, userAgent } = await clientInfo();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await sql()`insert into public.sessions (id, user_id, expires_at, user_agent, ip)
    values (${sha256(token)}, ${userId}, ${expires.toISOString()}, ${userAgent}, ${ip})`;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    expires,
  });
}

/** Kennung der angemeldeten Person oder null. Einmal pro Request ausgewertet. */
export const getSessionUserId = cache(async (): Promise<string | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const id = sha256(token);
  const rows = await sql()`
    select s.user_id, s.last_seen_at < now() - interval '10 minutes' as stale
    from public.sessions s join public.app_users u on u.id = s.user_id
    where s.id = ${id} and s.expires_at > now() and (u.banned_until is null or u.banned_until < now())`;
  if (rows.length === 0) return null;
  if (rows[0].stale) await sql()`update public.sessions set last_seen_at = now() where id = ${id}`;
  return rows[0].user_id as string;
});

/** Aktuelle Sitzung beenden und Cookie löschen. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await sql()`delete from public.sessions where id = ${sha256(token)}`;
  store.delete(SESSION_COOKIE);
}

/** Alle Sitzungen einer Person beenden, optional bis auf die aktuelle. */
export async function destroyAllSessions(userId: string, opts: { keepCurrent?: boolean } = {}): Promise<void> {
  const token = opts.keepCurrent ? (await cookies()).get(SESSION_COOKIE)?.value : undefined;
  if (token) await sql()`delete from public.sessions where user_id = ${userId} and id <> ${sha256(token)}`;
  else await sql()`delete from public.sessions where user_id = ${userId}`;
}

/** Passwort setzen; beendet alle anderen Sitzungen und offenen Mail-Links. */
export async function setPassword(userId: string, pw: string, opts: { keepCurrentSession?: boolean } = {}): Promise<void> {
  const hash = await hashPassword(pw);
  await sql()`update public.app_users set password_hash = ${hash}, password_changed_at = now() where id = ${userId}`;
  await revokePendingAccess(userId);
  await destroyAllSessions(userId, { keepCurrent: opts.keepCurrentSession });
}

// ---------- Anmelde-Bremse ----------


/**
 * Zählt den Versuch, BEVOR geprüft wird, und liefert seine Nummer (oder null, wenn gebremst).
 * Die Sperren lassen gleichzeitige Anfragen nacheinander zählen; sonst kämen alle an der Grenze vorbei.
 * Jeder Versuch gilt als Fehlversuch, bis releaseAttempt() oder recordSuccess() ihn entfernt.
 */
export async function reserveAttempt(key: string): Promise<number | null> {
  const { ip } = await clientInfo();
  const email = key.slice(0, 200);
  const id = await sql().begin(async (tx) => {
    // Immer in derselben Reihenfolge sperren (IP, dann Adresse), damit nichts verklemmt
    await tx`select pg_advisory_xact_lock(hashtext(${"login-ip:" + (ip ?? "")}))`;
    await tx`select pg_advisory_xact_lock(hashtext(${"login-mail:" + email}))`;
    const [r] = await tx`
      select
        count(*) filter (where lower(email) = ${email}) as by_mail,
        count(*) filter (where ${ip}::text is not null and ip = ${ip}) as by_ip
      from public.login_attempts
      where not success and created_at > now() - make_interval(mins => ${THROTTLE_WINDOW_MIN})`;
    if (throttleState(Number(r.by_mail), Number(r.by_ip)).blocked) return null;
    const [row] = await tx`insert into public.login_attempts (email, ip, success) values (${email}, ${ip}, false) returning id`;
    return Number(row.id);
  });
  return id as number | null;
}

/** Der Versuch war richtig (oder zählt nicht): wieder entfernen. */
export async function releaseAttempt(id: number): Promise<void> {
  await sql()`delete from public.login_attempts where id = ${id}`;
}

/** Erfolgreiche Anmeldung: Fehlversuche dieser Adresse zurücksetzen. */
export async function recordSuccess(email: string): Promise<void> {
  const { ip } = await clientInfo();
  await sql()`delete from public.login_attempts where lower(email) = ${email} and not success`;
  await sql()`insert into public.login_attempts (email, ip, success) values (${email.slice(0, 200)}, ${ip}, true)`;
  // Alte Einträge wegräumen
  await sql()`delete from public.login_attempts where created_at < now() - interval '30 days'`;
}

/** Offene Mail-Links und halbfertige Anmeldungen verfallen (nach Passwort-/E-Mail-Wechsel oder Sperre). */
export async function revokePendingAccess(userId: string): Promise<void> {
  await sql()`delete from public.password_resets where user_id = ${userId}`;
  await sql()`delete from public.login_challenges where user_id = ${userId}`;
}

// ---------- Einmal-Links (Passwort vergessen, E-Mail bestätigen) ----------

export async function createMailToken(userId: string, purpose: "reset" | "email", newEmail?: string): Promise<string> {
  const token = newToken();
  await sql()`delete from public.password_resets where user_id = ${userId} and purpose = ${purpose}`;
  await sql()`insert into public.password_resets (token_hash, user_id, purpose, new_email, expires_at)
    values (${sha256(token)}, ${userId}, ${purpose}, ${newEmail ?? null}, now() + interval '1 hour')`;
  return token;
}

/** Prüft ein Token ohne es zu verbrauchen. */
export async function peekMailToken(token: string, purpose: "reset" | "email") {
  if (!token || token.length > 100) return null;
  const rows = await sql()`select user_id, new_email from public.password_resets
    where token_hash = ${sha256(token)} and purpose = ${purpose} and used_at is null and expires_at > now()`;
  return rows[0] ? { userId: rows[0].user_id as string, newEmail: rows[0].new_email as string | null } : null;
}

/** Verbraucht ein Token (einmalig). */
export async function consumeMailToken(token: string, purpose: "reset" | "email") {
  if (!token || token.length > 100) return null;
  const rows = await sql()`update public.password_resets set used_at = now()
    where token_hash = ${sha256(token)} and purpose = ${purpose} and used_at is null and expires_at > now()
    returning user_id, new_email`;
  return rows[0] ? { userId: rows[0].user_id as string, newEmail: rows[0].new_email as string | null } : null;
}

/** Eigene Sitzungen für „Angemeldete Geräte“ (id = Hash, nie das Token). */
export async function listSessions(userId: string) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  const current = token ? sha256(token) : "";
  const rows = await sql()`select id, created_at, last_seen_at, user_agent, ip from public.sessions
    where user_id = ${userId} and expires_at > now() order by last_seen_at desc`;
  return rows.map((r) => ({
    id: r.id as string,
    current: r.id === current,
    createdAt: r.created_at as string,
    lastSeenAt: r.last_seen_at as string,
    userAgent: (r.user_agent as string | null) ?? "",
    ip: (r.ip as string | null) ?? "",
  }));
}
