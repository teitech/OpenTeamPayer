"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadEntries, openBalance } from "@/lib/data";
import { formatEuro, greeting, sendMail, type Gender } from "@/lib/mail";
import { renderTemplate, unknownPlaceholders } from "@/lib/mailtemplate";
import { todayBerlin } from "@/lib/schedule";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveTemplate(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  const id = str(f, "id");
  const name = str(f, "name");
  const subject = str(f, "subject");
  const body = String(f.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!name || name.length > 60) return { error: "Bitte einen Namen mit höchstens 60 Zeichen angeben." };
  if (!subject || subject.length > 150) return { error: "Bitte einen Betreff mit höchstens 150 Zeichen angeben." };
  if (/[\r\n]/.test(subject)) return { error: "Der Betreff darf nur eine Zeile haben." };
  if (!body || body.length > 5000) return { error: "Bitte einen Text mit höchstens 5000 Zeichen angeben." };
  const bad = unknownPlaceholders(`${subject}\n${body}`);
  if (bad.length) return { error: `Unbekannter Platzhalter: ${bad.map((b) => `{${b}}`).join(", ")}. Bitte Schreibweise prüfen.` };

  const admin = createAdminClient();
  const values = { name, subject, body, updated_at: new Date().toISOString() };
  const q = id ? admin.from("mail_templates").update(values).eq("id", id) : admin.from("mail_templates").insert(values);
  const { error } = await q;
  if (error) return { error: error.message.includes("duplicate") ? "Eine Vorlage mit diesem Namen gibt es schon." : error.message };
  revalidatePath("/vorlagen");
  return { ok: id ? "Gespeichert." : "Vorlage angelegt." };
}

export async function deleteTemplate(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  const { error } = await createAdminClient().from("mail_templates").delete().eq("id", str(f, "id"));
  if (error) return { error: error.message };
  revalidatePath("/vorlagen");
  return { ok: "Gelöscht." };
}

/** Schickt eine Vorlage an ein einzelnes Mitglied und protokolliert den Versand. */
export async function sendTemplateMail(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const memberId = str(f, "member_id");
  const admin = createAdminClient();
  const [{ data: m }, { data: t }] = await Promise.all([
    admin.from("profiles").select("id, email, gender, first_name, last_name, role, active").eq("id", memberId).maybeSingle(),
    admin.from("mail_templates").select("name, subject, body").eq("id", str(f, "template_id")).maybeSingle(),
  ]);
  if (!m || !m.active) return { error: "Mitglied nicht gefunden oder deaktiviert." };
  if (!t) return { error: "Bitte eine Vorlage auswählen." };
  // Wie beim Konto: Der Kassenwart darf nur Teammitglieder (und sich selbst) anschreiben, der Admin alle.
  if (actor.role !== "admin" && m.role !== "mitglied" && m.id !== actor.id) return { error: "Keine Berechtigung für dieses Mitglied." };

  const today = todayBerlin();
  if (!f.get("again")) {
    const { count } = await admin
      .from("mail_log").select("id", { count: "exact", head: true })
      .eq("member_id", m.id).eq("template_name", t.name).eq("sent_on", today);
    if (count) return { error: "Diese Vorlage wurde heute schon an dieses Mitglied gesendet. Setze das Häkchen „Trotzdem noch einmal senden“." };
  }

  const open = openBalance(await loadEntries(admin, m.id));
  const vars = {
    Anrede: greeting(m.gender as Gender, m.first_name),
    Vorname: m.first_name,
    Nachname: m.last_name,
    "Offener Betrag": formatEuro(Math.max(open, 0)),
    Absender: `${actor.first_name} ${actor.last_name}`,
  };
  const subject = renderTemplate(t.subject, vars).replace(/[\r\n]+/g, " ");
  try {
    await sendMail(m.email, subject, renderTemplate(t.body, vars).split("\n"));
  } catch {
    return { error: "Die Mail konnte nicht gesendet werden. Bitte später erneut versuchen." };
  }
  const { error } = await admin.from("mail_log").insert({ member_id: m.id, template_name: t.name, subject, sent_by: actor.id, sent_on: today });
  revalidatePath(`/mitglieder/${m.id}`);
  return { ok: `Mail „${t.name}“ an ${m.first_name} ${m.last_name} gesendet.${error ? " (Protokoll konnte nicht gespeichert werden.)" : ""}` };
}
