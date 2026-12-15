import "server-only";
import { createAdminClient } from "./supabase/admin";
import { addDays } from "./schedule";
import { berlinToUtcMs, fmtTime, nextWeekdayDates } from "./eventtime";

type Admin = ReturnType<typeof createAdminClient>;

export const MAX_UPCOMING = 4;

export type EventRow = {
  id: string; series_id: string | null; title: string; event_date: string; event_time: string; note: string | null;
  deadline_hours: number | null; cancelled: boolean; cancel_reason: string | null;
};
export type ResponseRow = { event_id: string; member_id: string; status: "ja" | "nein"; portions: number; comment: string | null };

export async function loadUpcoming(admin: Admin, today: string): Promise<EventRow[]> {
  const { data } = await admin
    .from("events")
    .select("id, series_id, title, event_date, event_time, note, deadline_hours, cancelled, cancel_reason")
    .gte("event_date", today)
    .order("event_date")
    .order("event_time");
  return (data ?? []) as EventRow[];
}

/** Hält für jede aktive Serie bis zu 4 künftige (nicht abgesagte) Termine bereit. Idempotent. */
export async function fillSeries(admin: Admin, today: string): Promise<number> {
  const { data: series } = await admin.from("event_series").select("*").eq("active", true);
  let created = 0;
  for (const s of series ?? []) {
    const { data: existing } = await admin.from("events").select("event_date, event_time, cancelled").eq("series_id", s.id).gte("event_date", today);
    const now = Date.now();
    const started = (date: string, time: string) => berlinToUtcMs(date, fmtTime(time)) <= now;
    const taken = new Set((existing ?? []).map((e) => e.event_date));
    // Noch nicht begonnene, nicht abgesagte Termine zählen als „künftig“
    let have = (existing ?? []).filter((e) => !e.cancelled && !started(e.event_date, e.event_time)).length;
    for (const date of nextWeekdayDates(today, s.weekday, MAX_UPCOMING + (existing?.length ?? 0) + 1)) {
      if (have >= MAX_UPCOMING) break;
      if (taken.has(date) || started(date, s.event_time)) continue;
      const { error } = await admin.from("events").insert({
        series_id: s.id, title: s.title, event_date: date, event_time: s.event_time, note: s.note, deadline_hours: s.deadline_hours, created_by: s.created_by,
      });
      if (!error) { created++; have++; } else if (error.code !== "23505") throw new Error(error.message);
    }
  }
  return created;
}

/** Am Tag nach dem Termin: nur die anonymen Summen behalten, Namen/Antworten/Kommentare löschen. Alte Termine nach 90 Tagen entfernen. */
export async function archivePast(admin: Admin, today: string): Promise<number> {
  const { data: past } = await admin.from("events").select("id").lt("event_date", today).is("archived_at", null);
  for (const e of past ?? []) {
    const { data: rs } = await admin.from("event_responses").select("status, portions").eq("event_id", e.id);
    const yes = (rs ?? []).filter((r) => r.status === "ja");
    await admin.from("events").update({
      final_yes: yes.length, final_no: (rs ?? []).length - yes.length, final_portions: yes.reduce((s, r) => s + r.portions, 0), archived_at: new Date().toISOString(),
    }).eq("id", e.id);
    await admin.from("event_responses").delete().eq("event_id", e.id);
  }
  // Einkäufer-Einträge bleiben 30 Tage, damit Admin/Kassenwart den Einkauf noch bestätigen können (Ranking)
  const { data: old } = await admin.from("events").select("id").lt("event_date", addDays(today, -30));
  if (old?.length) await admin.from("event_buyers").delete().in("event_id", old.map((o) => o.id));
  await admin.from("events").delete().lt("event_date", addDays(today, -90));
  return past?.length ?? 0;
}
