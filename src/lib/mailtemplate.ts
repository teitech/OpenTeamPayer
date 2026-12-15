/** Platzhalter in Mail-Vorlagen. Reine Funktionen (ohne Server-Abhängigkeit), damit sie auch in der Vorschau laufen. */
export const PLACEHOLDERS = [
  { key: "Anrede", text: "Anrede passend zum Geschlecht, z. B. „Lieber Max,“ (mit Komma)" },
  { key: "Vorname", text: "Vorname des Mitglieds" },
  { key: "Nachname", text: "Nachname des Mitglieds" },
  { key: "Offener Betrag", text: "aktuell offener Betrag, z. B. 25,00 €" },
  { key: "Absender", text: "Name der Person, die die Mail auslöst" },
] as const;

export type TemplateVars = Record<(typeof PLACEHOLDERS)[number]["key"], string>;

const TOKEN = /\{([^{}\n]+)\}/g;
const KNOWN = new Set<string>(PLACEHOLDERS.map((p) => p.key));

/** Platzhalter, die es nicht gibt (z. B. Tippfehler). */
export function unknownPlaceholders(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(TOKEN)) if (!KNOWN.has(m[1])) found.add(m[1]);
  return [...found];
}

/** Ersetzt bekannte Platzhalter in einem Durchgang (eingesetzte Werte werden nie erneut ausgewertet). */
export function renderTemplate(text: string, vars: TemplateVars): string {
  return text.replace(TOKEN, (all, key: string) => (KNOWN.has(key) ? vars[key as keyof TemplateVars] : all));
}
