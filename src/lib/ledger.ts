import { addDays } from "./schedule";

export type LedgerEntry = {
  id: string;
  type: "forderung" | "zahlung" | "gutschrift" | "belastung" | "storno";
  amount: number; // positiv = offen, negativ = bezahlt/gutgeschrieben
  due_date: string | null;
  reverses_id: string | null;
};

const cents = (n: number) => Math.round(n * 100);

/** Offener Betrag in Euro (positiv = Mitglied schuldet, negativ = Guthaben). */
export function balance(entries: LedgerEntry[]): number {
  return entries.reduce((s, e) => s + cents(e.amount), 0) / 100;
}

/**
 * Verzug: Offener Betrag übersteigt die Forderungen (und Vorschüsse mit Rückzahlungsdatum), die noch innerhalb der Karenz liegen
 * (älteste Forderungen werden zuerst beglichen). Storniert wird über Gegenbuchung, die den Saldo schon korrigiert.
 */
export function isOverdue(entries: LedgerEntry[], graceDays: number, today: string): boolean {
  const limit = addDays(today, -graceDays);
  const reversed = new Set(entries.filter((e) => e.type === "storno" && e.reverses_id).map((e) => e.reverses_id!));
  const recent = entries
    .filter((e) => (e.type === "forderung" || e.type === "belastung") && e.due_date && e.due_date >= limit && !reversed.has(e.id))
    .reduce((s, e) => s + cents(e.amount), 0);
  return entries.reduce((s, e) => s + cents(e.amount), 0) > recent;
}
