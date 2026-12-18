import { DEFAULT_PORTIONS, portionText, type PortionSettings } from "./settings";

/** Aufschlüsselung der Portionen: „4 Personen mit 2 Brötchen“, absteigend nach Portionen. */
export function portionBreakdown(portions: number[]): { people: number; each: number }[] {
  const counts = new Map<number, number>();
  for (const p of portions) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts.entries()].map(([each, people]) => ({ people, each })).sort((a, b) => b.each - a.each);
}

const people = (n: number) => `${n} ${n === 1 ? "Person" : "Personen"}`;

export const breakdownLabel = (b: { people: number; each: number }, p: PortionSettings = DEFAULT_PORTIONS) => `${people(b.people)} mit ${portionText(b.each, p)}`;

/** Kurztext zum Kopieren, z. B. „Frühstück Fr 13.11.2026: 9 Personen, 17 Brötchen. Einkauf: A, B“. */
export function shoppingSummary(title: string, dateLabel: string, yes: number, totalPortions: number, buyers: string[], p: PortionSettings = DEFAULT_PORTIONS): string {
  const count = p.enabled ? `${people(yes)}, ${portionText(totalPortions, p)}` : people(yes);
  return `${title} ${dateLabel}: ${count}.${buyers.length ? ` Einkauf: ${buyers.join(", ")}` : ""}`;
}
