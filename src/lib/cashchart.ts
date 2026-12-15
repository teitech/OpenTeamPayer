import { addDays, addMonths } from "./schedule";

/** Tagessumme der Kassenbuchungen (Einnahmen positiv, Ausgaben negativ). */
export type DayNet = { day: string; net: number };
export type RangeKey = "1m" | "3m" | "6m" | "1y" | "all";

export const RANGES: { key: RangeKey; label: string; months?: number }[] = [
  { key: "1m", label: "1 Monat", months: 1 },
  { key: "3m", label: "3 Monate", months: 3 },
  { key: "6m", label: "6 Monate", months: 6 },
  { key: "1y", label: "1 Jahr", months: 12 },
  { key: "all", label: "Alles" },
];

export type Point = { date: string; value: number; delta: number | null };
export type Series = { points: Point[]; start: string; end: string; startValue: number; endValue: number };

const cents = (n: number) => Math.round(n * 100) / 100;

/** Tage seit 1970 für ein ISO-Datum (YYYY-MM-DD), für die x-Achse. */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Baut den Kassenstand-Verlauf als Stufenfunktion: Der Stand gilt ab dem Buchungstag,
 * bis die nächste Buchung kommt. Erster Punkt = Stand zu Beginn des Zeitraums,
 * letzter Punkt = heute (bzw. letzte Buchung, falls in der Zukunft).
 */
export function buildSeries(days: DayNet[], range: RangeKey, today: string): Series {
  const sorted = days
    .map((d) => ({ date: d.day.slice(0, 10), net: Number(d.net) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const lastDate = sorted.length ? sorted[sorted.length - 1].date : today;
  const end = lastDate > today ? lastDate : today;

  const months = RANGES.find((r) => r.key === range)?.months;
  let start = months ? addMonths(today, -months) : sorted.length ? addDays(sorted[0].date, -1) : today;
  if (start > end) start = end;

  let running = 0;
  let i = 0;
  while (i < sorted.length && sorted[i].date <= start) running += sorted[i++].net;
  const points: Point[] = [{ date: start, value: cents(running), delta: null }];
  while (i < sorted.length) {
    const date = sorted[i].date;
    let net = 0;
    while (i < sorted.length && sorted[i].date === date) net += sorted[i++].net;
    running += net;
    points.push({ date, value: cents(running), delta: cents(net) });
  }
  const last = points[points.length - 1];
  if (last.date !== end) points.push({ date: end, value: last.value, delta: null });
  return { points, start, end, startValue: points[0].value, endValue: points[points.length - 1].value };
}

/** „Schöne“ Achsenwerte zwischen lo und hi (ca. `target` Stück). */
export function niceTicks(lo: number, hi: number, target = 4): number[] {
  const span = hi - lo || 1;
  const raw = span / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}
