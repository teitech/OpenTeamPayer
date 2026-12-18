"use server";

import { revalidatePath } from "next/cache";
import { requireStaff, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { isIsoDate } from "@/lib/money";
import { todayBerlin } from "@/lib/schedule";
import { CANCEL_REASONS, berlinToUtcMs, fmtEventDate, fmtTime, isLocked, lockMs } from "@/lib/eventtime";
import { greeting, sendMail, type Gender } from "@/lib/mail";
import { MAX_UPCOMING, fillSeries } from "@/lib/events";
import { getSettings } from "@/lib/data";
import { DISABLED_MESSAGE } from "@/lib/settings";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const isStarted = (e: { event_date: string; event_time: string }) => berlinToUtcMs(e.event_date, fmtTime(e.event_time)) <= Date.now();
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function refresh() {
  revalidatePath("/");
  revalidatePath("/termine");
  revalidatePath("/termine/verwalten");
}

/** Antwort auf einen Termin. Mitglieder antworten für sich; Admin/Kassenwart dürfen für andere eintragen (auch nach Anmeldeschluss). */
export async function saveResponse(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireUser();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const memberId = str(f, "member_id") || me.id;
  const forOther = memberId !== me.id;
  if (forOther && me.role === "mitglied") return { error: "Keine Berechtigung." };
  const status = str(f, "status");
  if (status !== "ja" && status !== "nein") return { error: "Bitte „Ich komme“ oder „Ich komme nicht“ wählen." };
  const comment = str(f, "comment");
  if (comment.length > 140) return { error: "Der Kommentar darf höchstens 140 Zeichen haben." };
  const ps = (await getSettings()).portions;
  const portions = status !== "ja" ? 0 : ps.enabled ? Number(str(f, "portions") || ps.defaultCount) : 1;
  if (status === "ja" && (!Number.isInteger(portions) || portions < 1 || portions > ps.max)) return { error: `Bitte eine Anzahl zwischen 1 und ${ps.max} wählen.` };

  const admin = createAdminClient();
  const { data: ev } = await admin.from("events").select("id, event_date, event_time, deadline_hours, cancelled").eq("id", str(f, "event_id")).maybeSingle();
  if (!ev) return { error: "Termin nicht gefunden." };
  if (ev.cancelled) return { error: "Dieser Termin wurde abgesagt." };
  if (ev.event_date < todayBerlin()) return { error: "Dieser Termin ist vorbei." };
  if (!forOther && isLocked(ev)) return { error: "Der Anmeldeschluss ist vorbei. Bitte sprich mit Admin oder Kassenwart." };
  if (forOther) {
    const { data: m } = await admin.from("profiles").select("active").eq("id", memberId).maybeSingle();
    if (!m?.active) return { error: "Mitglied nicht gefunden." };
  }
  const { error } = await admin.from("event_responses").upsert(
    { event_id: ev.id, member_id: memberId, status, portions, comment: comment || null, updated_at: new Date().toISOString() },
    { onConflict: "event_id,member_id" },
  );
  if (error) return { error: error.message };
  refresh();
  return { ok: "Gespeichert." };
}

function readEvent(f: FormData) {
  const title = str(f, "title");
  const time = str(f, "event_time") || "09:00";
  const note = str(f, "note");
  const dl = str(f, "deadline_hours");
  if (!title || title.length > 80) return { error: "Bitte einen Titel mit höchstens 80 Zeichen angeben." } as const;
  if (!TIME.test(time)) return { error: "Ungültige Uhrzeit." } as const;
  if (note.length > 300) return { error: "Die Notiz darf höchstens 300 Zeichen haben." } as const;
  const hours = dl === "" ? null : Number(dl);
  if (hours !== null && (!Number.isInteger(hours) || hours < 0 || hours > 168)) return { error: "Anmeldeschluss: bitte ganze Stunden zwischen 0 und 168 angeben oder leer lassen." } as const;
  return { title, event_time: time, note: note || null, deadline_hours: hours } as const;
}

export async function createEvent(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireStaff();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const e = readEvent(f);
  if ("error" in e) return e;
  const date = str(f, "event_date");
  const today = todayBerlin();
  if (!isIsoDate(date) || date < today) return { error: "Bitte ein Datum ab heute angeben." };
  const admin = createAdminClient();
  const { count } = await admin.from("events").select("id", { count: "exact", head: true }).is("series_id", null).eq("cancelled", false).gte("event_date", today);
  if ((count ?? 0) >= MAX_UPCOMING) return { error: `Es sind höchstens ${MAX_UPCOMING} einzelne künftige Termine möglich. Lösche oder sage einen ab.` };
  const { error } = await admin.from("events").insert({ ...e, event_date: date, created_by: me.id });
  if (error) return { error: error.message };
  refresh();
  return { ok: "Termin angelegt." };
}

export async function createSeries(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireStaff();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const e = readEvent(f);
  if ("error" in e) return e;
  const weekday = Number(str(f, "weekday"));
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { error: "Bitte einen Wochentag wählen." };
  const admin = createAdminClient();
  const { count } = await admin.from("event_series").select("id", { count: "exact", head: true }).eq("active", true);
  if ((count ?? 0) >= 5) return { error: "Es sind höchstens 5 wiederkehrende Termine möglich. Beende zuerst einen." };
  const { error } = await admin.from("event_series").insert({ ...e, weekday, created_by: me.id });
  if (error) return { error: error.message };
  await fillSeries(admin, todayBerlin());
  refresh();
  return { ok: "Wiederkehrender Termin angelegt. Die nächsten Termine stehen schon bereit." };
}

/** Termin ausfallen lassen (mit Grund) oder wieder aktivieren. Betroffene (Zusagen, Einkäufer) bekommen eine Mail. */
export async function setEventStatus(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const eventId = str(f, "id");
  const cancel = !!f.get("cancelled");
  const admin = createAdminClient();
  const { data: ev } = await admin.from("events").select("id, title, event_date, event_time, cancelled, cancel_reason").eq("id", eventId).maybeSingle();
  if (!ev) return { error: "Termin nicht gefunden." };

  let reason: string | null = null;
  if (cancel) {
    const kind = str(f, "reason_kind");
    const text = str(f, "reason_text");
    if (!(CANCEL_REASONS as readonly string[]).includes(kind)) return { error: "Bitte einen Grund wählen." };
    if (kind === "Sonstiges" && !text) return { error: "Bitte bei „Sonstiges“ kurz den Grund schreiben." };
    if (text.length > 100) return { error: "Der Grund darf höchstens 100 Zeichen haben." };
    reason = kind === "Sonstiges" ? text : text ? `${kind}: ${text}` : kind;
  }
  if (ev.cancelled === cancel && (ev.cancel_reason ?? null) === reason) return { ok: "Keine Änderung." };

  const { error } = await admin.from("events").update({ cancelled: cancel, cancel_reason: reason }).eq("id", ev.id);
  if (error) return { error: error.message };

  // Nur wer zugesagt hat oder einkaufen wollte, wird informiert (nicht die Person, die absagt)
  if (ev.cancelled !== cancel) {
    const [{ data: yes }, { data: buyers }] = await Promise.all([
      admin.from("event_responses").select("member_id").eq("event_id", ev.id).eq("status", "ja"),
      admin.from("event_buyers").select("member_id").eq("event_id", ev.id),
    ]);
    const ids = [...new Set([...(yes ?? []), ...(buyers ?? [])].map((r) => r.member_id))].filter((id) => id !== actor.id);
    const { data: people } = ids.length ? await admin.from("profiles").select("email, gender, first_name").in("id", ids).eq("active", true) : { data: [] };
    const when = `${fmtEventDate(ev.event_date)}, ${fmtTime(ev.event_time)} Uhr`;
    const url = `${process.env.APP_URL ?? ""}/termine`;
    for (const m of people ?? []) {
      sendMail(
        m.email,
        cancel ? `OpenTeamPayer: ${ev.title} fällt aus (${fmtEventDate(ev.event_date)})` : `OpenTeamPayer: ${ev.title} findet doch statt (${fmtEventDate(ev.event_date)})`,
        cancel
          ? [greeting(m.gender as Gender, m.first_name), "", `der Termin „${ev.title}“ (${when}) fällt leider aus.`, `Grund: ${reason}`, "", url]
          : [greeting(m.gender as Gender, m.first_name), "", `gute Nachricht: Der Termin „${ev.title}“ (${when}) findet doch statt.`, "Deine bisherige Antwort bleibt bestehen.", "", url],
      ).catch(() => {});
    }
  }
  refresh();
  return { ok: cancel ? "Termin fällt aus. Betroffene wurden informiert." : "Termin findet wieder statt." };
}

/** Anmeldeschluss eines einzelnen Termins ändern (auch nach Ablauf, z. B. um die Anmeldung wieder zu öffnen). Keine Mail. */
export async function setDeadline(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const dl = str(f, "deadline_hours");
  const hours = dl === "" ? null : Number(dl);
  if (hours !== null && (!Number.isInteger(hours) || hours < 0 || hours > 168)) return { error: "Bitte ganze Stunden zwischen 0 und 168 angeben oder leer lassen (= bis zum Beginn)." };
  const admin = createAdminClient();
  const { data: ev } = await admin.from("events").select("id, event_date, event_time").eq("id", str(f, "id")).maybeSingle();
  if (!ev) return { error: "Termin nicht gefunden." };
  if (isStarted(ev)) return { error: "Dieser Termin hat schon begonnen." };
  const { error } = await admin.from("events").update({ deadline_hours: hours }).eq("id", ev.id);
  if (error) return { error: error.message };
  refresh();
  const until = new Date(lockMs({ ...ev, deadline_hours: hours }));
  return { ok: `Gespeichert. Anmeldung möglich bis ${until.toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} Uhr.` };
}

export async function deleteEvent(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const { error } = await createAdminClient().from("events").delete().eq("id", str(f, "id"));
  if (error) return { error: error.message };
  refresh();
  return { ok: "Termin gelöscht." };
}

export async function endSeries(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const { error } = await createAdminClient().from("event_series").update({ active: false }).eq("id", str(f, "id"));
  if (error) return { error: error.message };
  refresh();
  return { ok: "Wiederkehrender Termin beendet. Bereits angelegte Termine bleiben bestehen." };
}

export async function setReminderPref(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireUser();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const { error } = await createAdminClient().from("profiles").update({ event_reminders: !!f.get("event_reminders") }).eq("id", me.id);
  if (error) return { error: error.message };
  revalidatePath("/konto");
  return { ok: "Gespeichert." };
}

/** Sich selbst als Einkäufer für einen Termin eintragen oder wieder austragen. */
export async function setBuyer(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireUser();
  if (!(await getSettings()).features.events) return { error: DISABLED_MESSAGE };
  const eventId = str(f, "event_id");
  const admin = createAdminClient();
  const { data: ev } = await admin.from("events").select("id, event_date, event_time, cancelled").eq("id", eventId).maybeSingle();
  if (!ev) return { error: "Termin nicht gefunden." };
  if (ev.cancelled) return { error: "Dieser Termin wurde abgesagt." };
  if (isStarted(ev)) return { error: "Dieser Termin hat schon begonnen." };
  if (str(f, "intent") === "leave") {
    const { error } = await admin.from("event_buyers").delete().eq("event_id", eventId).eq("member_id", me.id);
    if (error) return { error: error.message };
    refresh();
    return { ok: "Du bist nicht mehr als Einkäufer eingetragen." };
  }
  const comment = str(f, "comment");
  if (comment.length > 140) return { error: "Der Kommentar darf höchstens 140 Zeichen haben." };
  const { error } = await admin.from("event_buyers").upsert({ event_id: eventId, member_id: me.id, comment: comment || null }, { onConflict: "event_id,member_id" });
  if (error) return { error: error.message };
  refresh();
  return { ok: "Danke! Du bist als Einkäufer eingetragen." };
}
