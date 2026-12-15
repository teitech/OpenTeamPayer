"use server";

import { redirect } from "next/navigation";
import { createAdminClient, sql } from "@/lib/db";
import { validateNewPassword } from "@/lib/password";
import { sendMail, greeting, type Gender } from "@/lib/mail";
import { setAccountEmail } from "@/lib/accounts";
import {
  consumeMailToken,
  createMailToken,
  createSession,
  destroySession,
  getSessionUserId,
  isThrottled,
  recordAttempt,
  setPassword,
  verifyPassword,
} from "@/lib/session";

export type FormState = { error?: string; ok?: string } | undefined;

const THROTTLED = "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.";
const LINK_INVALID = "Der Link ist abgelaufen oder wurde schon benutzt. Bitte erneut anfordern.";
const appUrl = () => (process.env.APP_URL ?? "").replace(/\/$/, "");

async function account(email: string) {
  const rows = await sql()`select u.id, u.password_hash, u.banned_until, p.active, p.must_change_password,
      p.temp_password_expires_at, p.first_name, p.gender
    from public.app_users u left join public.profiles p on p.id = u.id
    where lower(u.email) = ${email}`;
  return rows[0];
}
const isBanned = (u: { banned_until?: unknown }) => Boolean(u.banned_until && new Date(String(u.banned_until)) > new Date());

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Bitte E-Mail und Passwort eingeben." };
  if (await isThrottled(email)) return { error: THROTTLED };

  const u = await account(email);
  const ok = await verifyPassword(password, u?.password_hash);
  if (!u || !ok) {
    await recordAttempt(email, false);
    return { error: "E-Mail oder Passwort ist falsch." };
  }
  if (!u.active || isBanned(u)) return { error: "Dieses Konto ist nicht aktiv." };
  if (u.must_change_password && u.temp_password_expires_at && new Date(u.temp_password_expires_at) < new Date()) {
    return { error: "Das vorläufige Passwort ist abgelaufen. Bitte Kassenwart oder Admin um ein neues bitten." };
  }
  await recordAttempt(email, true);
  await createSession(u.id);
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
  const bad = validateNewPassword(pw, current || undefined);
  if (bad) return { error: bad };

  const userId = await getSessionUserId();
  if (!userId) redirect("/login");
  const [u] = await sql()`select password_hash from public.app_users where id = ${userId}`;
  if (!current || !(await verifyPassword(current, u?.password_hash))) {
    return { error: "Das bisherige Passwort stimmt nicht." };
  }
  await setPassword(userId, pw, { keepCurrentSession: true });
  await createAdminClient()
    .from("profiles")
    .update({ must_change_password: false, temp_password_expires_at: null })
    .eq("id", userId);
  redirect("/");
}

/** Antwort ist immer neutral, damit nicht verraten wird, ob eine Adresse existiert. */
export async function forgotPassword(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const neutral = { ok: "Wenn die Adresse bekannt ist, wurde ein Link zum Zurücksetzen verschickt (1 Stunde gültig)." };
  if (!email || (await isThrottled(email))) return neutral;
  // Jede Anforderung zählt wie ein Fehlversuch, damit niemand massenhaft Mails auslösen kann.
  await recordAttempt(email, false);
  const u = await account(email);
  if (u?.active && !isBanned(u)) {
    const token = await createMailToken(u.id, "reset");
    try {
      await sendMail(email, "TeamPayer: Passwort zurücksetzen", [
        greeting(u.gender as Gender, u.first_name),
        "",
        "für dein TeamPayer-Konto wurde ein neues Passwort angefordert.",
        `Neues Passwort festlegen: ${appUrl()}/passwort-neu?token=${token}`,
        "Der Link ist 1 Stunde gültig und funktioniert nur einmal.",
        "",
        "Falls du das nicht warst, kannst du diese Mail ignorieren. Dein Passwort bleibt dann unverändert.",
      ]);
    } catch {
      // Neutral bleiben; der Fehler steht im Server-Protokoll.
    }
  }
  return neutral;
}

export async function setNewPassword(_: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const pw = String(formData.get("password") ?? "");
  if (pw !== String(formData.get("password2") ?? "")) return { error: "Die beiden Passwörter stimmen nicht überein." };
  const bad = validateNewPassword(pw);
  if (bad) return { error: bad };
  const t = await consumeMailToken(token, "reset");
  if (!t) return { error: LINK_INVALID };
  await setPassword(t.userId, pw);
  await createAdminClient()
    .from("profiles")
    .update({ must_change_password: false, temp_password_expires_at: null })
    .eq("id", t.userId);
  await createSession(t.userId);
  redirect("/");
}

/** Schickt einen Bestätigungslink an die neue Adresse; erst die Bestätigung ändert die E-Mail. */
export async function changeEmail(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Bitte eine gültige E-Mail-Adresse eingeben." };
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");
  const [me] = await sql()`select email, first_name, gender from public.profiles where id = ${userId}`;
  if (!me) redirect("/login");
  if (String(me.email).toLowerCase() === email) return { error: "Das ist bereits deine E-Mail-Adresse." };
  const [taken] = await sql()`select 1 from public.app_users where lower(email) = ${email}`;
  if (taken) return { error: "Diese E-Mail-Adresse ist bereits vergeben." };

  const token = await createMailToken(userId, "email", email);
  try {
    await sendMail(email, "TeamPayer: Neue E-Mail-Adresse bestätigen", [
      greeting(me.gender as Gender, me.first_name),
      "",
      "bitte bestätige deine neue E-Mail-Adresse für TeamPayer:",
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
  if (old) {
    try {
      await sendMail(old.email, "TeamPayer: E-Mail-Adresse geändert", [
        greeting(old.gender as Gender, old.first_name),
        "",
        `die E-Mail-Adresse deines TeamPayer-Kontos wurde auf ${t.newEmail} geändert.`,
        "Falls du das nicht warst, wende dich bitte sofort an Kassenwart oder Admin.",
      ]);
    } catch {
      // Hinweis-Mail ist nicht kritisch
    }
  }
  return { ok: `Deine E-Mail-Adresse ist jetzt ${t.newEmail}. Bitte melde dich künftig damit an.` };
}
