"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { createAdminClient } from "@/lib/db";
import { greeting, sendMail, type Gender } from "@/lib/mail";
import {
  badBroadcastPlaceholders, buildBroadcast, BROADCAST_BODY_MAX, BROADCAST_COOLDOWN_MIN, BROADCAST_SUBJECT_MAX,
} from "@/lib/broadcast";
import { todayBerlin } from "@/lib/schedule";
import type { FormState } from "./auth";

/** Aktive Mitglieder, die die Person anschreiben darf: Admin alle, Kassenwart Teammitglieder und sich selbst. */
export async function broadcastRecipients(actor: { id: string; role: string }) {
  const { data } = await createAdminClient().from("profiles").select("id, email, gender, first_name, last_name, role").eq("active", true);
  return (data ?? []).filter((m) => actor.role === "admin" || m.role === "mitglied" || m.id === actor.id);
}

/** Schickt eine Mail an alle erlaubten aktiven Mitglieder, jedem einzeln mit persönlicher Anrede. */
export async function sendBroadcast(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const subject = String(f.get("subject") ?? "").trim();
  const body = String(f.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!subject || subject.length > BROADCAST_SUBJECT_MAX) return { error: `Bitte einen Betreff mit höchstens ${BROADCAST_SUBJECT_MAX} Zeichen angeben.` };
  if (!body || body.length > BROADCAST_BODY_MAX) return { error: `Bitte einen Text mit höchstens ${BROADCAST_BODY_MAX} Zeichen angeben.` };
  const bad = badBroadcastPlaceholders(`${subject}\n${body}`);
  if (bad.length) return { error: `Nicht erlaubter Platzhalter: ${bad.map((b) => `{${b}}`).join(", ")}. Erlaubt sind {Vorname}, {Nachname} und {Absender}.` };
  if (!f.get("confirm")) return { error: "Bitte bestätige mit dem Haken, dass die Mail jetzt an alle gehen soll." };

  const admin = createAdminClient();
  const since = new Date(Date.now() - BROADCAST_COOLDOWN_MIN * 60_000).toISOString();
  const { count } = await admin.from("mail_log").select("id", { count: "exact", head: true })
    .eq("template_name", "Rundmail").eq("sent_by", actor.id).gte("created_at", since);
  if (count) return { error: `Du hast gerade erst eine Rundmail gesendet. Bitte warte ${BROADCAST_COOLDOWN_MIN} Minuten, damit nichts doppelt ankommt.` };

  const recipients = await broadcastRecipients(actor);
  if (!recipients.length) return { error: "Es gibt keine Empfänger." };
  const sender = `${actor.first_name} ${actor.last_name}`;
  const today = todayBerlin();
  const failed: string[] = [];
  let sent = 0;
  for (let i = 0; i < recipients.length; i += 4) {
    await Promise.all(recipients.slice(i, i + 4).map(async (m) => {
      const mail = buildBroadcast(subject, body, { greeting: greeting(m.gender as Gender, m.first_name), firstName: m.first_name, lastName: m.last_name }, sender);
      try {
        await sendMail(m.email, mail.subject, mail.lines, { replyTo: actor.email });
        sent++;
        await admin.from("mail_log").insert({ member_id: m.id, template_name: "Rundmail", subject: mail.subject, sent_by: actor.id, sent_on: today });
      } catch {
        failed.push(`${m.first_name} ${m.last_name}`);
      }
    }));
  }
  await audit(actor.id, "rundmail_gesendet", null, { empfaenger: sent, fehlgeschlagen: failed.length });
  revalidatePath("/rundmail");
  if (failed.length) return { error: `${sent} von ${recipients.length} Mails gesendet. Nicht angekommen bei: ${failed.join(", ")}. Bitte prüfe die Adressen und schreibe diese Personen einzeln an.` };
  return { ok: `Die Mail wurde an ${sent} Mitglieder gesendet.` };
}
