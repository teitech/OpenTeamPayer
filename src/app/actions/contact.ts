"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { CONTACT_LIMIT_PER_HOUR, CONTACT_TOPICS, CONTACT_MAX_LENGTH } from "@/lib/contact";
import pkg from "../../../package.json";
import { getSettings } from "@/lib/data";
import { DISABLED_MESSAGE } from "@/lib/settings";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function sendContact(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireUser();
  if (!(await getSettings()).features.messages) return { error: DISABLED_MESSAGE };
  const toAdmin = !!f.get("to_admin");
  const toKassenwart = !!f.get("to_kassenwart");
  const topic = str(f, "topic");
  const message = String(f.get("message") ?? "").replace(/\r\n/g, "\n").trim();
  if (!toAdmin && !toKassenwart) return { error: "Bitte mindestens einen Empfänger wählen: Admin und/oder Kassenwart." };
  if (!(CONTACT_TOPICS as readonly string[]).includes(topic)) return { error: "Bitte einen Betreff auswählen." };
  if (!message) return { error: "Bitte eine Nachricht schreiben." };
  if (message.length > CONTACT_MAX_LENGTH) return { error: `Die Nachricht darf höchstens ${CONTACT_MAX_LENGTH} Zeichen haben.` };

  const admin = createAdminClient();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("contact_log").select("id", { count: "exact", head: true }).eq("sender_id", me.id).gte("created_at", since);
  if ((count ?? 0) >= CONTACT_LIMIT_PER_HOUR) return { error: `Du hast in der letzten Stunde schon ${CONTACT_LIMIT_PER_HOUR} Nachrichten gesendet. Bitte warte etwas.` };

  // Empfänger kommen immer aus der Datenbank, nie aus dem Formular. Wer sich selbst wählt, bekommt nichts.
  const roles = [...(toAdmin ? ["admin"] : []), ...(toKassenwart ? ["kassenwart"] : [])];
  const { data: rec } = await admin.from("profiles").select("id, email, role").eq("active", true).in("role", roles);
  const to = [...new Set((rec ?? []).filter((r) => r.id !== me.id).map((r) => r.email))];
  if (to.length === 0) return { error: "Es gibt keinen anderen Empfänger in dieser Gruppe. Bitte wähle eine weitere Gruppe." };

  const sender = `${me.first_name} ${me.last_name}`;
  // Nur Gruppen nennen, in denen tatsächlich jemand erreicht wird
  const reached = new Set((rec ?? []).filter((r) => r.id !== me.id).map((r) => r.role));
  const group = [reached.has("admin") && "Admin", reached.has("kassenwart") && "Kassenwart"].filter(Boolean).join(" und ");
  const lines = [
    `Nachricht von ${sender} (${me.email}) an ${group}`,
    `Betreff: ${topic}`,
    "",
    ...message.split("\n"),
  ];
  if (topic === "Fehler in OpenTeamPayer") {
    const ua = ((await headers()).get("user-agent") ?? "unbekannt").slice(0, 200);
    lines.push("", "–", `Technische Angaben: OpenTeamPayer Version ${pkg.version}`, `Browser: ${ua}`);
  }
  lines.push("", "–", `Zum Antworten einfach auf diese Mail antworten, die Antwort geht an ${me.email}.`);
  try {
    await sendMail(to, `OpenTeamPayer: ${topic} – von ${sender}`, lines, { replyTo: me.email });
    if (f.get("copy")) {
      await sendMail(me.email, `OpenTeamPayer: Kopie deiner Nachricht (${topic})`, ["Das ist die Kopie deiner Nachricht an " + group + ":", "", ...lines.slice(3)]).catch(() => {});
    }
  } catch {
    return { error: "Die Nachricht konnte nicht gesendet werden. Bitte versuche es später noch einmal." };
  }
  await admin.from("contact_log").insert({ sender_id: me.id, topic, to_admin: toAdmin, to_kassenwart: toKassenwart });
  revalidatePath("/nachricht");
  return { ok: `Nachricht an ${group} gesendet.` };
}
