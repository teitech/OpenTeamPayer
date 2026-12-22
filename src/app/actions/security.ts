"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireUser, needsTwoFactorSetup } from "@/lib/auth";
import { sql } from "@/lib/db";
import { audit } from "@/lib/audit";
import { sendSecurityNotice } from "@/lib/mail";
import { confirmSetup, disableMfa, mfaStatus, regenerateRecoveryCodes, startSetup, verifySecondFactor } from "@/lib/mfa";
import { destroyAllSessions, releaseAttempt, reserveAttempt, verifyPassword } from "@/lib/session";

const THROTTLED = "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.";
/** Eigener Zähler für Code-Eingaben in einer bestehenden Sitzung (gegen Durchprobieren). */
const mfaKey = (userId: string) => `mfa:${userId}`;
import type { FormState } from "./auth";

export type CodesState = { error?: string; ok?: string; codes?: string[] } | undefined;

/** Einrichtung beginnen (neues Geheimnis erzeugen); die Seite zeigt danach den QR-Code. */
export async function beginTwoFactor(): Promise<void> {
  const me = await requireUser({ allowTwoFactorSetup: true });
  const st = await mfaStatus(me.id);
  if (!st.enabled) await startSetup(me.id, me.email);
  redirect("/zwei-faktor");
}

export async function confirmTwoFactor(_: CodesState, f: FormData): Promise<CodesState> {
  const me = await requireUser({ allowTwoFactorSetup: true });
  const attempt = await reserveAttempt(mfaKey(me.id));
  if (attempt === null) return { error: THROTTLED };
  const codes = await confirmSetup(me.id, String(f.get("code") ?? "").slice(0, 20));
  if (!codes) {
    return { error: "Der Code stimmt nicht. Bitte den aktuellen 6-stelligen Code aus der App eingeben." };
  }
  await releaseAttempt(attempt);
  await audit(me.id, "zwei_faktor_an", me.id);
  await sendSecurityNotice(me, "Die Zwei-Faktor-Anmeldung für dein OpenTeamPayer-Konto wurde eingeschaltet");
  // Kein revalidatePath: die Seite würde neu rendern und die einmalig angezeigten Codes verschwinden lassen
  return { ok: "Die Zwei-Faktor-Anmeldung ist eingeschaltet.", codes };
}

export async function newRecoveryCodes(_: CodesState, f: FormData): Promise<CodesState> {
  const me = await requireUser();
  const attempt = await reserveAttempt(mfaKey(me.id));
  if (attempt === null) return { error: THROTTLED };
  if (!(await verifySecondFactor(me.id, String(f.get("code") ?? "").slice(0, 40)))) {
    return { error: "Der Code stimmt nicht." };
  }
  await releaseAttempt(attempt);
  const codes = await regenerateRecoveryCodes(me.id);
  await audit(me.id, "wiederherstellungscodes_neu", me.id);
  return { ok: "Neue Wiederherstellungscodes erstellt. Die alten gelten nicht mehr.", codes };
}

export async function disableTwoFactor(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireUser();
  const attempt = await reserveAttempt(mfaKey(me.id));
  if (attempt === null) return { error: THROTTLED };
  const [u] = await sql()`select password_hash from public.app_users where id = ${me.id}`;
  if (!(await verifyPassword(String(f.get("password") ?? "").slice(0, 200), u?.password_hash))) {
    return { error: "Das Passwort stimmt nicht." };
  }
  if (!(await verifySecondFactor(me.id, String(f.get("code") ?? "").slice(0, 40)))) {
    return { error: "Der Code stimmt nicht." };
  }
  await releaseAttempt(attempt);
  await disableMfa(me.id);
  if (await needsTwoFactorSetup({ ...me, totp_enabled_at: null })) {
    // Für Admin/Kassenwart Pflicht: direkt neu einrichten (z. B. neues Handy)
    await audit(me.id, "zwei_faktor_aus", me.id, { neu_einrichten: true });
    redirect("/zwei-faktor");
  }
  await audit(me.id, "zwei_faktor_aus", me.id);
  await sendSecurityNotice(me, "Die Zwei-Faktor-Anmeldung für dein OpenTeamPayer-Konto wurde ausgeschaltet");
  revalidatePath("/zwei-faktor");
  return { ok: "Die Zwei-Faktor-Anmeldung ist ausgeschaltet." };
}

/** Admin setzt die Zwei-Faktor-Anmeldung einer anderen Person zurück (z. B. Handy verloren). Nie für sich selbst. */
export async function resetTwoFactorFor(_: FormState, f: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (id === admin.id) return { error: "Die eigene Zwei-Faktor-Anmeldung kann nur ein anderer Admin zurücksetzen." };
  const [t] = await sql()`select p.id, p.email, p.first_name, p.last_name, p.gender, u.totp_enabled_at
    from public.profiles p join public.app_users u on u.id = p.id where p.id = ${id}`;
  if (!t) return { error: "Mitglied nicht gefunden." };
  if (!t.totp_enabled_at) return { error: "Für dieses Konto ist keine Zwei-Faktor-Anmeldung eingerichtet." };
  await disableMfa(id);
  await destroyAllSessions(id);
  await audit(admin.id, "zwei_faktor_zurueckgesetzt", id);
  await sendSecurityNotice(t as never, `${admin.first_name} ${admin.last_name} hat die Zwei-Faktor-Anmeldung deines OpenTeamPayer-Kontos zurückgesetzt. Du kannst sie unter „Mein Konto“ neu einrichten`);
  revalidatePath(`/mitglieder/${id}`);
  return { ok: "Zwei-Faktor-Anmeldung zurückgesetzt. Die Person wurde per Mail informiert und auf allen Geräten abgemeldet." };
}

/** Ein angemeldetes Gerät abmelden (nur eigene Sitzungen). */
export async function endSession(f: FormData): Promise<void> {
  const me = await requireUser();
  const id = String(f.get("id") ?? "");
  await sql()`delete from public.sessions where id = ${id} and user_id = ${me.id}`;
  revalidatePath("/konto");
}

/** Alle anderen Geräte abmelden (dieses bleibt angemeldet). */
export async function endOtherSessions(): Promise<void> {
  const me = await requireUser();
  await destroyAllSessions(me.id, { keepCurrent: true });
  revalidatePath("/konto");
}
