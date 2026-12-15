import { addDays } from "./schedule";

/** Kaffeetassen für eine Punktzahl: bis 10 einzeln, darüber „☕ × n“. */
export function cups(n: number): string {
  if (n <= 0) return "–";
  return n <= 10 ? "☕".repeat(n) : `☕ × ${n}`;
}

export type Standing = { id: string; name: string; points: number };

/** Plätze mit Gleichstand (Wettbewerbsplatzierung: 1, 1, 3). Sortiert nach Punkten, dann Name. */
export function rankStandings<T extends Standing>(list: T[]): (T & { place: number })[] {
  const sorted = [...list].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "de"));
  return sorted.map((s, i) => ({ ...s, place: i > 0 && sorted[i - 1].points === s.points ? 0 : i + 1 })).reduce<(T & { place: number })[]>((acc, s) => {
    acc.push({ ...s, place: s.place || acc[acc.length - 1].place });
    return acc;
  }, []);
}

/**
 * Bonus: Wer sich erst am Vortag oder am Tag des Termins einträgt und dabei der Erste ist,
 * springt kurzfristig ein und bekommt 2 statt 1 Punkt.
 */
export function shoppingPoints(
  buyer: { member_id: string; created_at: string },
  allBuyers: { member_id: string; created_at: string }[],
  eventDate: string,
  berlinDateOf: (iso: string) => string,
): { points: 1 | 2; bonus: boolean } {
  const late = berlinDateOf(buyer.created_at) >= addDays(eventDate, -1);
  const first = !allBuyers.some((b) => b.member_id !== buyer.member_id && b.created_at < buyer.created_at);
  return late && first ? { points: 2, bonus: true } : { points: 1, bonus: false };
}
