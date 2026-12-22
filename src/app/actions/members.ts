"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireStaff, type Profile, type Role } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { banAccount, createAccount, deleteAccount, setAccountEmail, setAccountPassword } from "@/lib/accounts";
import { generateTempPassword, TEMP_PASSWORD_DAYS } from "@/lib/password";
import { sendPasswordReset, sendSecurityNotice, sendWelcome, type Gender } from "@/lib/mail";
import { isIsoDate } from "@/lib/money";
import { isRecurring, type Schedule } from "@/lib/schedule";
import { balance } from "@/lib/ledger";
import { audit } from "@/lib/audit";
import type { FormState } from "./auth";

const GENDERS: Gender[] = ["m", "w", "d"];
const SCHEDULES: Schedule[] = ["pausiert", "monatlich", "vierteljaehrlich", "halbjaehrlich", "jaehrlich"];
const ROLES: Role[] = ["admin", "kassenwart", "mitglied"];

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const inDays = (d: number) => new Date(Date.now() + d * 86400_000).toISOString();

/** Kassenwart darf Stammdaten/Zugänge nur von Teammitgliedern verwalten, Zahlungseinstellungen von allen. */
function canManageAccount(actor: Profile, target: { id: string; role: Role }) {
  return actor.role === "admin" || target.role === "mitglied" || target.id === actor.id;
}

type PaymentFields = {
  payment_model_id: string;
  schedule: Schedule;
  next_due_date: string | null;
  due_day: number | null;
};

async function readPayment(f: FormData): Promise<PaymentFields | { error: string }> {
  const schedule = str(f, "schedule") as Schedule;
  if (!SCHEDULES.includes(schedule)) return { error: "Bitte eine Zahlungsfälligkeit wählen." };
  const admin = createAdminClient();
  const modelId = str(f, "payment_model_id");

  if (!modelId) return { error: "Bitte ein Zahlungsmodell wählen." };
  const { data: model } = await admin.from("payment_models").select("id").eq("id", modelId).maybeSingle();
  if (!model) return { error: "Zahlungsmodell nicht gefunden." };

  if (isRecurring(schedule)) {
    const start = str(f, "start_date");
    if (!isIsoDate(start)) return { error: "Bitte das erste Fälligkeitsdatum wählen." };
    return { payment_model_id: modelId, schedule, next_due_date: start, due_day: Number(start.slice(8, 10)) };
  }
  return { payment_model_id: modelId, schedule, next_due_date: null, due_day: null };
}

export async function createMember(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const first_name = str(f, "first_name");
  const last_name = str(f, "last_name");
  const email = str(f, "email").toLowerCase();
  const gender = str(f, "gender") as Gender;
  if (!first_name || !last_name) return { error: "Vor- und Nachname sind Pflicht." };
  if (!emailOk(email)) return { error: "Bitte eine gültige E-Mail-Adresse angeben." };
  if (!GENDERS.includes(gender)) return { error: "Bitte das Geschlecht (m/w/d) wählen." };

  let role: Role = "mitglied";
  const wanted = str(f, "role") as Role;
  if (actor.role === "admin" && ROLES.includes(wanted)) role = wanted;

  const pay = await readPayment(f);
  if ("error" in pay) return pay;

  const admin = createAdminClient();
  const temp = generateTempPassword();
  let newId: string;
  try {
    const created = await createAccount(email, temp);
    if (created === "exists") return { error: "Diese E-Mail-Adresse ist bereits vergeben." };
    newId = created;
  } catch {
    return { error: "Konto konnte nicht angelegt werden." };
  }
  const { error: profErr } = await admin.from("profiles").insert({
    id: newId,
    first_name,
    last_name,
    email,
    gender,
    role,
    ...pay,
    must_change_password: true,
    temp_password_expires_at: inDays(TEMP_PASSWORD_DAYS),
  });
  if (profErr) {
    await deleteAccount(newId);
    return { error: "Profil konnte nicht angelegt werden: " + profErr.message };
  }

  try {
    await sendWelcome({ email, gender, first_name }, temp);
  } catch (err) {
    revalidatePath("/mitglieder");
    return { error: `Mitglied wurde angelegt, aber die Willkommens-Mail konnte nicht gesendet werden (${(err as Error).message}). Bitte „Passwort zurücksetzen“ verwenden.` };
  }
  await audit(actor.id, "mitglied_angelegt", newId, { rolle: role });
  revalidatePath("/mitglieder");
  redirect(`/mitglieder/${newId}`);
}

export async function updateMember(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const id = str(f, "id");
  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!target) return { error: "Mitglied nicht gefunden." };

  const update: Record<string, unknown> = {};
  if (canManageAccount(actor, target)) {
    const first_name = str(f, "first_name");
    const last_name = str(f, "last_name");
    const email = str(f, "email").toLowerCase();
    const gender = str(f, "gender") as Gender;
    if (!first_name || !last_name) return { error: "Vor- und Nachname sind Pflicht." };
    if (!emailOk(email)) return { error: "Bitte eine gültige E-Mail-Adresse angeben." };
    if (!GENDERS.includes(gender)) return { error: "Bitte das Geschlecht wählen." };
    Object.assign(update, { first_name, last_name, gender });
    if (email !== target.email) {
      if ((await setAccountEmail(id, email)) === "exists") return { error: "Diese E-Mail-Adresse ist bereits vergeben." };
      update.email = email;
    }
  }
  if (actor.role === "admin") {
    const role = str(f, "role") as Role;
    if (ROLES.includes(role)) update.role = role;
  }

  const pay = await readPayment(f);
  if ("error" in pay) return pay;
  Object.assign(update, pay);

  const { error } = await admin.from("profiles").update(update).eq("id", id);
  if (error) return { error: error.message };
  if (update.role && update.role !== target.role) await audit(actor.id, "rolle_geaendert", id, { von: target.role, an: update.role });
  if (update.email && update.email !== target.email) {
    await audit(actor.id, "email_geaendert", id);
    // Hinweis an die bisherige Adresse, damit eine unerwünschte Änderung auffällt
    await sendSecurityNotice(
      { email: target.email, gender: target.gender, first_name: target.first_name },
      `${actor.first_name} ${actor.last_name} hat die E-Mail-Adresse deines OpenTeamPayer-Kontos auf ${update.email} geändert`,
    );
  }
  revalidatePath("/mitglieder");
  revalidatePath(`/mitglieder/${id}`);
  return { ok: "Gespeichert." };
}

/** Sperrzeit gegen versehentliches Mehrfach-Auslösen (jede Auslösung macht das vorherige Passwort ungültig). */
const RESET_COOLDOWN_MS = 2 * 60_000;

export async function resetMemberPassword(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const id = str(f, "id");
  const admin = createAdminClient();
  const { data: t } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!t || !t.active) return { error: "Mitglied nicht gefunden oder deaktiviert." };
  if (!canManageAccount(actor, t)) return { error: "Dafür ist ein Admin nötig." };

  // Letzte Auslösung = Ablaufzeit des vorläufigen Passworts minus Gültigkeitsdauer
  if (t.must_change_password && t.temp_password_expires_at) {
    const sentAt = new Date(t.temp_password_expires_at).getTime() - TEMP_PASSWORD_DAYS * 86400_000;
    if (Date.now() - sentAt < RESET_COOLDOWN_MS) {
      return { error: `Das vorläufige Passwort wurde gerade erst verschickt (${new Date(sentAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })} Uhr). Bitte kurz warten, die Mail ist unterwegs.` };
    }
  }

  const temp = generateTempPassword();
  try {
    await setAccountPassword(id, temp);
  } catch (e) {
    return { error: "Das Passwort konnte nicht zurückgesetzt werden: " + (e as Error).message };
  }
  try {
    await audit(actor.id, "passwort_zurueckgesetzt", id);
    await sendPasswordReset({ email: t.email, gender: t.gender, first_name: t.first_name }, temp);
  } catch {
    return { error: `Das Passwort wurde zurückgesetzt, aber die Mail an ${t.email} konnte nicht gesendet werden. Bitte noch einmal auslösen.` };
  }
  await admin.from("profiles").update({ must_change_password: true, temp_password_expires_at: inDays(TEMP_PASSWORD_DAYS) }).eq("id", id);
  revalidatePath(`/mitglieder/${id}`);
  return { ok: `Fertig: Ein neues vorläufiges Passwort wurde an ${t.email} geschickt (${new Date().toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })} Uhr). Das alte Passwort gilt nicht mehr.` };
}

export async function deactivateMember(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const id = str(f, "id");
  if (id === actor.id) return { error: "Du kannst dein eigenes Konto nicht deaktivieren." };
  const admin = createAdminClient();
  const { data: t } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!t) return { error: "Mitglied nicht gefunden." };
  if (!canManageAccount(actor, t)) return { error: "Dafür ist ein Admin nötig." };

  const { data: entries } = await admin.from("member_ledger").select("id, type, amount, due_date, reverses_id").eq("member_id", id);
  const list = entries ?? [];
  if (list.length === 0) {
    // Noch keine Buchungen: komplett löschen (z. B. Tippfehler beim Anlegen)
    const { error: de } = await admin.from("profiles").delete().eq("id", id);
    if (de) return { error: de.message };
    await deleteAccount(id);
    await audit(actor.id, "mitglied_geloescht", id);
    revalidatePath("/mitglieder");
    redirect("/mitglieder");
  }
  const open = balance(list as never);
  if (open !== 0 && f.get("force") !== "on") {
    return { error: `Das Konto ist nicht ausgeglichen (${open.toFixed(2).replace(".", ",")} €). Bitte erst ausgleichen oder zum Deaktivieren das Häkchen setzen.` };
  }
  const { error } = await admin.from("profiles").update({ active: false, schedule: "pausiert", next_due_date: null }).eq("id", id);
  if (error) return { error: error.message };
  await banAccount(id);
  await audit(actor.id, "mitglied_deaktiviert", id);
  revalidatePath("/mitglieder");
  redirect("/mitglieder");
}

export async function anonymizeMember(f: FormData): Promise<void> {
  const actor = await requireAdmin();
  const id = str(f, "id");
  const admin = createAdminClient();
  const { data: t } = await admin.from("profiles").select("active").eq("id", id).maybeSingle();
  if (!t || t.active) return; // nur bereits deaktivierte Mitglieder
  const email = `geloescht-${id}@invalid.example`;
  await setAccountEmail(id, email);
  await admin.from("profiles").update({ first_name: "Gelöschtes", last_name: "Mitglied" }).eq("id", id);
  await audit(actor.id, "mitglied_anonymisiert", id);
  revalidatePath("/mitglieder");
}
