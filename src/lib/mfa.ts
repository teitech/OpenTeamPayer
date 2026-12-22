import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
import { open, seal } from "./secretbox";
import { hashRecoveryCode, newRecoveryCodes, newTotpSecret, totpUri, verifyTotp } from "./totp";

/** Zwei-Faktor-Anmeldung: Einrichtung, Prüfung, Wiederherstellungscodes, Anmelde-Zwischenschritt. */

export const CHALLENGE_COOKIE = "tp_2fa";
const CHALLENGE_MINUTES = 5;
const CHALLENGE_MAX_ATTEMPTS = 5;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function mfaStatus(userId: string) {
  const [r] = await sql()`select totp_enabled_at, totp_pending_enc is not null as pending,
      (select count(*)::int from public.recovery_codes where user_id = ${userId} and used_at is null) as codes_left
    from public.app_users where id = ${userId}`;
  return { enabled: Boolean(r?.totp_enabled_at), enabledAt: r?.totp_enabled_at as string | null, pending: Boolean(r?.pending), codesLeft: (r?.codes_left as number) ?? 0 };
}

/** Beginnt die Einrichtung (neues Geheimnis, noch nicht aktiv). Liefert otpauth-URI und Geheimnis zum Abtippen. */
export async function startSetup(userId: string, account: string) {
  const secret = newTotpSecret();
  await sql()`update public.app_users set totp_pending_enc = ${seal(secret)} where id = ${userId}`;
  return { uri: totpUri(secret, account), secret };
}

export async function pendingSetup(userId: string, account: string) {
  const [r] = await sql()`select totp_pending_enc from public.app_users where id = ${userId}`;
  if (!r?.totp_pending_enc) return null;
  const secret = open(r.totp_pending_enc);
  return { uri: totpUri(secret, account), secret };
}

async function replaceRecoveryCodes(userId: string): Promise<string[]> {
  const codes = newRecoveryCodes();
  await sql().begin(async (tx) => {
    await tx`delete from public.recovery_codes where user_id = ${userId}`;
    for (const c of codes) await tx`insert into public.recovery_codes (user_id, code_hash) values (${userId}, ${hashRecoveryCode(c)})`;
  });
  return codes;
}

/** Bestätigt die Einrichtung mit einem Code aus der App. Liefert die Wiederherstellungscodes oder null. */
export async function confirmSetup(userId: string, code: string): Promise<string[] | null> {
  const [r] = await sql()`select totp_pending_enc from public.app_users where id = ${userId}`;
  if (!r?.totp_pending_enc) return null;
  const secret = open(r.totp_pending_enc);
  const step = verifyTotp(secret, code, null);
  if (step === null) return null;
  await sql()`update public.app_users set totp_secret_enc = ${r.totp_pending_enc}, totp_pending_enc = null,
    totp_enabled_at = now(), totp_last_step = ${step} where id = ${userId}`;
  return replaceRecoveryCodes(userId);
}

export async function regenerateRecoveryCodes(userId: string) {
  return replaceRecoveryCodes(userId);
}

export async function disableMfa(userId: string) {
  await sql().begin(async (tx) => {
    await tx`update public.app_users set totp_secret_enc = null, totp_pending_enc = null, totp_enabled_at = null, totp_last_step = null where id = ${userId}`;
    await tx`delete from public.recovery_codes where user_id = ${userId}`;
  });
}

/** Prüft einen App-Code oder einen Wiederherstellungscode (der dann verbraucht ist). */
export async function verifySecondFactor(userId: string, input: string): Promise<"totp" | "recovery" | null> {
  const code = input.trim();
  const [r] = await sql()`select totp_secret_enc, totp_last_step from public.app_users where id = ${userId}`;
  if (!r?.totp_secret_enc) return null;
  if (/^\d{3}\s?\d{3}$/.test(code)) {
    const step = verifyTotp(open(r.totp_secret_enc), code, r.totp_last_step === null ? null : Number(r.totp_last_step));
    if (step === null) return null;
    // Bedingt schreiben, damit zwei gleichzeitige Anmeldungen mit demselben Code nicht beide gelingen
    const upd = await sql()`update public.app_users set totp_last_step = ${step}
      where id = ${userId} and (totp_last_step is null or totp_last_step < ${step}) returning id`;
    return upd.length ? "totp" : null;
  }
  const used = await sql()`update public.recovery_codes set used_at = now()
    where user_id = ${userId} and code_hash = ${hashRecoveryCode(code)} and used_at is null returning id`;
  return used.length ? "recovery" : null;
}

// ---------- Zwischenschritt bei der Anmeldung ----------

export async function createChallenge(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await sql()`delete from public.login_challenges where user_id = ${userId} or expires_at < now()`;
  await sql()`insert into public.login_challenges (id, user_id, expires_at)
    values (${sha256(token)}, ${userId}, now() + make_interval(mins => ${CHALLENGE_MINUTES}))`;
  (await cookies()).set(CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    sameSite: "lax",
    path: "/",
    maxAge: CHALLENGE_MINUTES * 60,
  });
}

/** Offene Anmeldung (Passwort war richtig) oder null. */
export async function readChallenge(): Promise<{ id: string; userId: string; attempts: number } | null> {
  const token = (await cookies()).get(CHALLENGE_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const [r] = await sql()`select id, user_id, attempts from public.login_challenges where id = ${sha256(token)} and expires_at > now()`;
  return r ? { id: r.id, userId: r.user_id, attempts: r.attempts } : null;
}

/**
 * Belegt einen der Code-Versuche, BEVOR der Code geprüft wird (auch bei gleichzeitigen Anfragen höchstens 5).
 * Liefert die noch übrigen Versuche oder null, wenn keiner mehr frei war.
 */
export async function claimChallengeAttempt(id: string): Promise<number | null> {
  const [r] = await sql()`update public.login_challenges set attempts = attempts + 1
    where id = ${id} and attempts < ${CHALLENGE_MAX_ATTEMPTS} returning attempts`;
  return r ? CHALLENGE_MAX_ATTEMPTS - Number(r.attempts) : null;
}

export async function dropChallenge(id: string): Promise<void> {
  await sql()`delete from public.login_challenges where id = ${id}`;
}

export async function endChallenge(id?: string) {
  if (id) await sql()`delete from public.login_challenges where id = ${id}`;
  (await cookies()).delete(CHALLENGE_COOKIE);
}
