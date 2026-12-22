"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient, sql } from "@/lib/db";
import { validateNewPassword } from "@/lib/password";
import { sendMail, sendSecurityNotice, greeting, type Gender } from "@/lib/mail";
import { audit } from "@/lib/audit";
import { claimChallengeAttempt, createChallenge, dropChallenge, endChallenge, readChallenge, verifySecondFactor } from "@/lib/mfa";
import { setAccountEmail } from "@/lib/accounts";
import {
  consumeMailToken,
  createMailToken,
  peekMailToken,
  createSession,
  destroySession,
  getSessionUserId,
  recordSuccess,
  releaseAttempt,
  reserveAttempt,
  setPassword,
  verifyPassword,
} from "@/lib/session";

export type FormState = { error?: string; ok?: string } | undefined;

const THROTTLED = "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.";
const LINK_INVALID = "Der Link ist abgelaufen oder wurde schon benutzt. Bitte erneut anfordern.";
const appUrl = () => (process.env.APP_URL ?? "").replace(/\/$/, "");

async function account(email: string) {
  const rows = await sql()`select u.id, u.email, u.password_hash, u.banned_until, u.totp_enabled_at, p.active, p.must_change_password,
      p.temp_password_expires_at, p.first_name, p.last_name, p.gender
    from public.app_users u left join public.profiles p on p.id = u.id
    where lower(u.email) = ${email}`;
  return rows[0];
}
const isBanned = (u: { banned_until?: unknown }) => Boolean(u.banned_until && new Date(String(u.banned_until)) > new Date());

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Bitte E-Mail und Passwort eingeben." };
  const attempt = await reserveAttempt(email);
  if (attempt === null) return { error: THROTTLED };

  const u = await account(email);
  const ok = await verifyPassword(password, u?.password_hash);
  if (!u || !ok) {
    return { error: "E-Mail oder Passwort ist falsch." };
  }
  // Passwort war richtig: zählt nicht als Fehlversuch
  await releaseAttempt(attempt);
  if (!u.active || isBanned(u)) return { error: "Dieses Konto ist nicht aktiv." };
  if (u.must_change_password && u.temp_password_expires_at && new Date(u.temp_password_expires_at) < new Date()) {
    return { error: "Das vorläufige Passwort ist abgelaufen. Bitte Kassenwart oder Admin um ein neues bitten." };
  }
  if (u.totp_enabled_at) {
    await createChallenge(u.id);
    redirect("/login/code");
  }
  await recordSuccess(email);
  await createSession(u.id);
  redirect(u.must_change_password ? "/passwort-aendern" : "/");
}

/** Zweiter Schritt der Anmeldung: Code aus der Authenticator-App oder Wiederherstellungscode. */
export async function loginCode(_: FormState, formData: FormData): Promise<FormState> {
  const code = String(formData.get("code") ?? "").slice(0, 40);
  const ch = await readChallenge();
  if (!ch) return { error: "Die Anmeldung ist abgelaufen. Bitte noch einmal mit Passwort anmelden." };
  const [u] = await sql()`select u.email, p.must_change_password, p.first_name, p.gender
    from public.app_users u join public.profiles p on p.id = u.id where u.id = ${ch.userId}`;
  if (!u) return { error: THROTTLED };
  const email = String(u.email).toLowerCase();
  if ((await reserveAttempt(email)) === null) return { error: THROTTLED };
  const exhausted = "Zu viele falsche Codes. Bitte noch einmal mit Passwort anmelden.";
  const left = await claimChallengeAttempt(ch.id);
  if (left === null) return { error: exhausted };
  const how = await verifySecondFactor(ch.userId, code);
  if (!how) {
    if (left === 0) await dropChallenge(ch.id);
    return { error: left ? "Der Code stimmt nicht. Bitte den aktuellen Code aus der App eingeben." : exhausted };
  }
  await endChallenge(ch.id);
  await recordSuccess(email);
  await createSession(ch.userId);
  if (how === "recovery") {
    await sendSecurityNotice({ email: u.email, gender: u.gender, first_name: u.first_name }, "Bei deiner Anmeldung wurde ein Wiederherstellungscode verwendet");
  }
  redirect(u.must_change_password ? "/passwort-aendern" : "/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const pw = String(formData.get("password") ?? "");
  const pw2 = String(formData.get("password2") ?? "");
  const current = String(formData.get("current") ?? "");
  if (pw !== pw2) return { error: "Die beiden Passwörter stimmen nicht überein." };

  const userId = await getSessionUserId();
  if (!userId) redirect("/login");
  const [u] = await sql()`select u.password_hash, p.first_name, p.last_name, p.email, p.gender, p.must_change_password
    from public.app_users u join public.profiles p on p.id = u.id where u.id = ${userId}`;
  if (!u) redirect("/login");
  const bad = validateNewPassword(pw, { firstName: u.first_name, lastName: u.last_name, email: u.email }, current || undefined);
  if (bad) return { error: bad };
  if (!current || !(await verifyPassword(current, u.password_hash))) {
    return { error: "Das bisherige Passwort stimmt nicht." };
  }
  await setPassword(userId, pw, { keepCurrentSession: true });
  await createAdminClient()
    .from("profiles")
    .update({ must_change_password: false, temp_password_expires_at: null })
    .eq("id", userId);
  await audit(userId, "passwort_geaendert", userId);
  // Beim ersten Festlegen (vorläufiges Passwort) keine Warnmail
  if (!u.must_change_password) {
    await sendSecurityNotice({ email: u.email, gender: u.gender, first_name: u.first_name }, "Das Passwort deines OpenTeamPayer-Kontos wurde geändert. Alle anderen Geräte wurden abgemeldet");
  }
  redirect("/");
}

/** Antwort ist immer neutral, damit nicht verraten wird, ob eine Adresse existiert. */
export async function forgotPassword(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const neutral = { ok: "Wenn die Adresse bekannt ist, wurde ein Link zum Zurücksetzen verschickt (1 Stunde gültig)." };
  // Jede Anforderung zählt, damit niemand massenhaft Mails auslösen kann. Eigener Zähler,
  // damit fremde Anforderungen nicht die Anmeldung der Person sperren.
  if (!email || (await reserveAttempt(`reset:${email}`)) === null) return neutral;
  // Erst nach der Antwort nachsehen und senden: sonst verrät die Dauer, ob es das Konto gibt
  after(async () => {
    const u = await account(email);
    if (!u?.active || isBanned(u)) return;
    const token = await createMailToken(u.id, "reset");
    try {
      await sendMail(email, "OpenTeamPayer: Passwort zurücksetzen", [
        greeting(u.gender as Gender, u.first_name),
        "",
        "für dein OpenTeamPayer-Konto wurde ein neues Passwort angefordert.",
        `Neues Passwort festlegen: ${appUrl()}/passwort-neu?token=${token}`,
        "Der Link ist 1 Stunde gültig und funktioniert nur einmal.",
        "",
        "Falls du das nicht warst, kannst du diese Mail ignorieren. Dein Passwort bleibt dann unverändert.",
      ]);
    } catch {
      // Neutral bleiben; der Fehler steht im Server-Protokoll.
    }
  });
  return neutral;
}

export async function setNewPassword(_: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const pw = String(formData.get("password") ?? "");
  if (pw !== String(formData.get("password2") ?? "")) return { error: "Die beiden Passwörter stimmen nicht überein." };
  const peek = await peekMailToken(token, "reset");
  if (!peek) return { error: LINK_INVALID };
  const [u] = await sql()`select u.totp_enabled_at, p.first_name, p.last_name, p.email, p.gender
    from public.app_users u join public.profiles p on p.id = u.id where u.id = ${peek.userId}`;
  const bad = validateNewPassword(pw, { firstName: u?.first_name, lastName: u?.last_name, email: u?.email });
  if (bad) return { error: bad };
  const t = await consumeMailToken(token, "reset");
  if (!t || !u) return { error: LINK_INVALID };
  await setPassword(t.userId, pw);
  await createAdminClient()
    .from("profiles")
    .update({ must_change_password: false, temp_password_expires_at: null })
    .eq("id", t.userId);
  await audit(t.userId, "passwort_geaendert", t.userId, { ueber: "Link" });
  await sendSecurityNotice({ email: u.email, gender: u.gender, first_name: u.first_name }, "Das Passwort deines OpenTeamPayer-Kontos wurde über „Passwort vergessen“ neu gesetzt. Alle Geräte wurden abgemeldet");
  // Mit Zwei-Faktor-Anmeldung ersetzt der Mail-Link nicht den zweiten Faktor
  if (u.totp_enabled_at) {
    await createChallenge(t.userId);
    redirect("/login/code");
  }
  await createSession(t.userId);
  redirect("/");
}

/** Schickt einen Bestätigungslink an die neue Adresse; erst die Bestätigung ändert die E-Mail. */
export async function changeEmail(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Bitte eine gültige E-Mail-Adresse eingeben." };
  const me = await requireUser();
  const userId = me.id;
  // Aktuelles Passwort verlangen: sonst reicht ein offenes Gerät, um das Konto zu übernehmen
  const attempt = await reserveAttempt(`pw:${userId}`);
  if (attempt === null) return { error: THROTTLED };
  const [acc] = await sql()`select password_hash from public.app_users where id = ${userId}`;
  if (!(await verifyPassword(String(formData.get("current") ?? "").slice(0, 200), acc?.password_hash))) {
    return { error: "Das Passwort stimmt nicht." };
  }
  await releaseAttempt(attempt);
  if (String(me.email).toLowerCase() === email) return { error: "Das ist bereits deine E-Mail-Adresse." };
  const [taken] = await sql()`select 1 from public.app_users where lower(email) = ${email}`;
  if (taken) return { error: "Diese E-Mail-Adresse ist bereits vergeben." };
  const [recent] = await sql()`select 1 from public.password_resets
    where user_id = ${userId} and purpose = 'email' and created_at > now() - interval '2 minutes'`;
  if (recent) return { error: "Es wurde gerade erst ein Bestätigungslink verschickt. Bitte kurz warten." };

  const token = await createMailToken(userId, "email", email);
  try {
    await sendMail(email, "OpenTeamPayer: Neue E-Mail-Adresse bestätigen", [
      greeting(me.gender as Gender, me.first_name),
      "",
      "bitte bestätige deine neue E-Mail-Adresse für OpenTeamPayer:",
      `${appUrl()}/email-bestaetigen?token=${token}`,
      "Der Link ist 1 Stunde gültig. Bis dahin bleibt deine bisherige Adresse aktiv.",
    ]);
  } catch {
    return { error: "Die Bestätigungsmail konnte nicht gesendet werden. Bitte später erneut versuchen." };
  }
  return { ok: `Ein Bestätigungslink wurde an ${email} geschickt. Die Änderung gilt, sobald du ihn bestätigt hast.` };
}

/** Bestätigung der neuen E-Mail (Formular auf /email-bestaetigen, damit Link-Vorschauen das Token nicht verbrauchen). */
export async function confirmEmail(_: FormState, formData: FormData): Promise<FormState> {
  const t = await consumeMailToken(String(formData.get("token") ?? ""), "email");
  if (!t?.newEmail) return { error: LINK_INVALID };
  const [old] = await sql()`select email, first_name, gender from public.profiles where id = ${t.userId}`;
  if ((await setAccountEmail(t.userId, t.newEmail)) === "exists") return { error: "Diese E-Mail-Adresse ist inzwischen vergeben." };
  await audit(t.userId, "email_geaendert", t.userId);
  if (old) {
    try {
      await sendMail(old.email, "OpenTeamPayer: E-Mail-Adresse geändert", [
        greeting(old.gender as Gender, old.first_name),
        "",
        `die E-Mail-Adresse deines OpenTeamPayer-Kontos wurde auf ${t.newEmail} geändert.`,
        "Falls du das nicht warst, wende dich bitte sofort an Kassenwart oder Admin.",
      ]);
    } catch {
      // Hinweis-Mail ist nicht kritisch
    }
  }
  return { ok: `Deine E-Mail-Adresse ist jetzt ${t.newEmail}. Bitte melde dich künftig damit an.` };
}
