/** Aufschlüsselung der Brötchen: „4 Personen mit 2 Brötchen“, absteigend nach Brötchen. */
export function portionBreakdown(portions: number[]): { people: number; each: number }[] {
  const counts = new Map<number, number>();
  for (const p of portions) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts.entries()].map(([each, people]) => ({ people, each })).sort((a, b) => b.each - a.each);
}

const people = (n: number) => `${n} ${n === 1 ? "Person" : "Personen"}`;
const rolls = (n: number) => `${n} Brötchen`;

export const breakdownLabel = (b: { people: number; each: number }) => `${people(b.people)} mit ${rolls(b.each)}`;

/** Kurztext zum Kopieren, z. B. „Frühstück Fr 13.11.2026: 9 Personen, 17 Brötchen. Einkauf: A, B“. */
export function shoppingSummary(title: string, dateLabel: string, yes: number, totalRolls: number, buyers: string[]): string {
  return `${title} ${dateLabel}: ${people(yes)}, ${rolls(totalRolls)}.${buyers.length ? ` Einkauf: ${buyers.join(", ")}` : ""}`;
}
