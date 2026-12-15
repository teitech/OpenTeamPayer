export type Schedule =
  | "pausiert"
  | "monatlich"
  | "vierteljaehrlich"
  | "halbjaehrlich"
  | "jaehrlich";

export const SCHEDULE_LABELS: Record<Schedule, string> = {
  pausiert: "Pausiert",
  monatlich: "Monatlich",
  vierteljaehrlich: "Vierteljährlich",
  halbjaehrlich: "Halbjährlich",
  jaehrlich: "Jährlich",
};

export const INTERVAL_MONTHS: Partial<Record<Schedule, number>> = {
  monatlich: 1,
  vierteljaehrlich: 3,
  halbjaehrlich: 6,
  jaehrlich: 12,
};

export function isRecurring(s: Schedule): boolean {
  return s in INTERVAL_MONTHS;
}

/** Heutiges Datum (YYYY-MM-DD) in Europe/Berlin. */
export function todayBerlin(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
}

function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** Addiert Monate; der Tag bleibt `anchorDay` (am Monatsende auf den letzten Tag begrenzt). */
export function addMonths(iso: string, months: number, anchorDay?: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const day = anchorDay ?? d;
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(day, daysInMonth(ny, nm));
  return `${ny}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

/** Betrag pro Fälligkeit = Monatsbeitrag × Intervall, in Cent gerundet. */
export function dueAmount(monthlyAmount: number, schedule: Schedule): number {
  const months = INTERVAL_MONTHS[schedule];
  if (!months) return 0;
  return Math.round(monthlyAmount * 100) * months / 100;
}

/** Preisfelder eines Zahlungsmodells (Supabase liefert numeric teils als String, leer = null). */
export type ModelPrices = {
  monthly_amount: number | string;
  price_quarterly?: number | string | null;
  price_half_yearly?: number | string | null;
  price_yearly?: number | string | null;
};

/** Betrag pro Fälligkeit: Sonderpreis des Intervalls, falls gesetzt, sonst Monatsbeitrag × Monate. */
export function priceFor(model: ModelPrices, schedule: Schedule): number {
  const special =
    schedule === "vierteljaehrlich" ? model.price_quarterly
    : schedule === "halbjaehrlich" ? model.price_half_yearly
    : schedule === "jaehrlich" ? model.price_yearly
    : null;
  if (special !== null && special !== undefined && special !== "") return Math.round(Number(special) * 100) / 100;
  return dueAmount(Number(model.monthly_amount), schedule);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
