import { addDays } from "./schedule";

export const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"] as const;
const SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"] as const;

/** Wochentag (0 = Sonntag) eines Datums YYYY-MM-DD. */
export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** „Fr 13.11.2026“ */
export function fmtEventDate(iso: string): string {
  return `${SHORT[weekdayOf(iso)]} ${iso.split("-").reverse().join(".")}`;
}

/** Uhrzeit ohne Sekunden: „09:00:00“ → „09:00“. */
export const fmtTime = (t: string) => t.slice(0, 5);

function berlinOffsetMs(utcMs: number): number {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(utcMs / 1000) * 1000;
}

/** Zeitpunkt (ms, UTC) für Datum + Uhrzeit in Europe/Berlin. */
export function berlinToUtcMs(date: string, time: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  return wall - berlinOffsetMs(wall - berlinOffsetMs(wall));
}

export type EventTiming = { event_date: string; event_time: string; deadline_hours: number | null };

/** Ab diesem Zeitpunkt können Mitglieder ihre Antwort nicht mehr ändern. */
export function lockMs(e: EventTiming): number {
  return berlinToUtcMs(e.event_date, fmtTime(e.event_time)) - (e.deadline_hours ?? 0) * 3600_000;
}
export const isLocked = (e: EventTiming, nowMs: number = Date.now()) => nowMs >= lockMs(e);

/** Die nächsten `count` Daten ab `from` (einschließlich) mit dem gewünschten Wochentag. */
export function nextWeekdayDates(from: string, weekday: number, count: number): string[] {
  const first = addDays(from, (weekday - weekdayOf(from) + 7) % 7);
  return Array.from({ length: count }, (_, i) => addDays(first, i * 7));
}

/** Hinweis „Einkäufer fehlt“: Termin ist heute oder morgen, nicht abgesagt und niemand ist eingetragen. */
export function needsBuyer(e: { event_date: string; cancelled: boolean }, buyerCount: number, today: string): boolean {
  return !e.cancelled && buyerCount === 0 && e.event_date <= addDays(today, 1);
}

/** Ostersonntag (Gauß) als YYYY-MM-DD. */
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Gesetzlicher Feiertag in Niedersachsen (Name) oder null. */
export function holidayName(iso: string): string | null {
  const year = Number(iso.slice(0, 4));
  const fixed: Record<string, string> = {
    "01-01": "Neujahr", "05-01": "Tag der Arbeit", "10-03": "Tag der Deutschen Einheit", "10-31": "Reformationstag",
    "12-25": "1. Weihnachtstag", "12-26": "2. Weihnachtstag",
  };
  if (fixed[iso.slice(5)]) return fixed[iso.slice(5)];
  const easter = easterSunday(year);
  const moving: [number, string][] = [[-2, "Karfreitag"], [1, "Ostermontag"], [39, "Christi Himmelfahrt"], [50, "Pfingstmontag"]];
  for (const [offset, name] of moving) if (addDays(easter, offset) === iso) return name;
  return null;
}

export const CANCEL_REASONS = ["Feiertag", "Urlaub", "Kein Einkäufer", "Sonstiges"] as const;
