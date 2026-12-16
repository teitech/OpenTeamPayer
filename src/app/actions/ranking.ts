"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { todayBerlin } from "@/lib/schedule";
import { berlinToUtcMs, fmtTime } from "@/lib/eventtime";
import { rankStandings, shoppingPoints } from "@/lib/ranking";
import { getSettings } from "@/lib/data";
import { DISABLED_MESSAGE } from "@/lib/settings";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const refresh = () => {
  revalidatePath("/ranking");
};
const thisYear = () => Number(todayBerlin().slice(0, 4));

/** Einkauf bestätigen (Punkt vergeben) oder als „nicht durchgeführt“ verwerfen. Eigene Einkäufe bestätigt eine andere Person. */
export async function confirmShopping(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  if (!(await getSettings()).features.ranking) return { error: DISABLED_MESSAGE };
  const eventId = str(f, "event_id");
  const memberId = str(f, "member_id");
  const decision = str(f, "decision");
  if (decision !== "confirm" && decision !== "reject") return { error: "Ungültige Aktion." };
  if (memberId === actor.id) return { error: "Eigene Einkäufe bestätigt eine andere Person (Admin oder Kassenwart)." };

  const admin = createAdminClient();
  const [{ data: ev }, { data: buyers }] = await Promise.all([
    admin.from("events").select("id, title, event_date, event_time, cancelled").eq("id", eventId).maybeSingle(),
    admin.from("event_buyers").select("member_id, created_at").eq("event_id", eventId),
  ]);
  const buyer = (buyers ?? []).find((b) => b.member_id === memberId);
  if (!ev || !buyer) return { error: "Eintrag nicht gefunden (vielleicht schon bearbeitet)." };
  if (ev.cancelled) return { error: "Dieser Termin ist ausgefallen, dafür gibt es keine Punkte." };
  if (berlinToUtcMs(ev.event_date, fmtTime(ev.event_time)) > Date.now()) return { error: "Der Termin hat noch nicht begonnen." };

  if (decision === "confirm") {
    const { points, bonus } = shoppingPoints(buyer, buyers ?? [], ev.event_date, (iso) => todayBerlin(new Date(iso)));
    const { error } = await admin.from("shopping_points").insert({
      member_id: memberId, season: Number(ev.event_date.slice(0, 4)), points, kind: "einkauf", event_id: ev.id, event_title: ev.title,
      event_date: ev.event_date, note: bonus ? "Bonus: kurzfristig eingesprungen" : null, created_by: actor.id,
    });
    if (error && error.code !== "23505") return { error: error.message };
  }
  await admin.from("event_buyers").delete().eq("event_id", eventId).eq("member_id", memberId);
  refresh();
  return { ok: decision === "confirm" ? "Einkauf bestätigt, Punkte vergeben." : "Als nicht durchgeführt entfernt." };
}

export async function saveReward(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireStaff();
  if (!(await getSettings()).features.ranking) return { error: DISABLED_MESSAGE };
  const season = Number(str(f, "season")) || thisYear();
  const reward = str(f, "reward");
  const admin = createAdminClient();
  if (!reward) {
    await admin.from("ranking_reward").delete().eq("season", season);
    refresh();
    return { ok: "Belohnung entfernt." };
  }
  if (reward.length > 300) return { error: "Die Belohnung darf höchstens 300 Zeichen haben." };
  const { error } = await admin.from("ranking_reward").upsert({ season, reward, updated_by: me.id, updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  refresh();
  return { ok: "Belohnung gespeichert." };
}

/** Admin/Kassenwart: Punkte anderer Mitglieder ergänzen oder abziehen, immer mit Begründung (eigene Punkte ändert eine andere Person). */
export async function adjustPoints(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireStaff();
  if (!(await getSettings()).features.ranking) return { error: DISABLED_MESSAGE };
  if (str(f, "member_id") === me.id) return { error: "Eigene Punkte darf eine andere Person (Admin/Kassenwart) korrigieren." };
  const points = Number(str(f, "points"));
  const note = str(f, "note");
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 50) return { error: "Bitte ganze Punkte zwischen -50 und 50 angeben (nicht 0)." };
  if (!note || note.length > 200) return { error: "Bitte eine Begründung mit höchstens 200 Zeichen angeben." };
  const admin = createAdminClient();
  const { data: m } = await admin.from("profiles").select("id").eq("id", str(f, "member_id")).eq("active", true).maybeSingle();
  if (!m) return { error: "Bitte ein Mitglied wählen." };
  const { error } = await admin.from("shopping_points").insert({ member_id: m.id, season: thisYear(), points, kind: "korrektur", note, created_by: me.id });
  if (error) return { error: error.message };
  refresh();
  return { ok: `Korrektur über ${points > 0 ? "+" : ""}${points} Punkte gespeichert.` };
}

/** Admin/Kassenwart: Die Top 3 (mit Gleichstand) eines Jahres als Gewinner festhalten. */
export async function closeSeason(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  if (!(await getSettings()).features.ranking) return { error: DISABLED_MESSAGE };
  const season = Number(str(f, "season"));
  if (!Number.isInteger(season) || season < 2020 || season > thisYear()) return { error: "Bitte ein gültiges Jahr angeben." };
  const admin = createAdminClient();
  const [{ data: pts }, { data: people }] = await Promise.all([
    admin.from("shopping_points").select("member_id, points").eq("season", season),
    admin.from("profiles").select("id, first_name, last_name"),
  ]);
  const sums = new Map<string, number>();
  for (const p of pts ?? []) sums.set(p.member_id, (sums.get(p.member_id) ?? 0) + p.points);
  const list = (people ?? []).filter((p) => (sums.get(p.id) ?? 0) > 0).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, points: sums.get(p.id)! }));
  const winners = rankStandings(list).filter((r) => r.place <= 3);
  if (winners.length === 0) return { error: `Für ${season} gibt es noch keine Punkte.` };
  await admin.from("ranking_winners").delete().eq("season", season);
  const { error } = await admin.from("ranking_winners").insert(winners.map((w) => ({ season, place: w.place, member_name: w.name, points: w.points })));
  if (error) return { error: error.message };
  refresh();
  return { ok: `Gewinner ${season} festgehalten.` };
}
