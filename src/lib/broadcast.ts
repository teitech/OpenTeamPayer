/** Rundmail an alle Mitglieder (reine Logik, ohne Server-Abhängigkeit, damit die Vorschau im Browser läuft). */
export const BROADCAST_SUBJECT_MAX = 150;
export const BROADCAST_BODY_MAX = 5000;
/** Mindestabstand zwischen zwei Rundmails derselben Person (Schutz vor Doppelklick). */
export const BROADCAST_COOLDOWN_MIN = 10;

export const BROADCAST_PLACEHOLDERS = [
  { key: "Vorname", text: "Vorname des Empfängers" },
  { key: "Nachname", text: "Nachname des Empfängers" },
  { key: "Absender", text: "Dein Name" },
] as const;

const TOKEN = /\{([^{}\n]+)\}/g;
const ALLOWED = new Set<string>(BROADCAST_PLACEHOLDERS.map((p) => p.key));

/** Platzhalter, die in einer Rundmail nicht erlaubt sind (Tippfehler oder z. B. {Offener Betrag}). */
export function badBroadcastPlaceholders(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(TOKEN)) if (!ALLOWED.has(m[1])) found.add(m[1]);
  return [...found];
}

/** Baut Betreff und Zeilen der Mail: Anrede vorweg, Grußformel mit Absender am Ende. */
export function buildBroadcast(
  subject: string,
  body: string,
  to: { greeting: string; firstName: string; lastName: string },
  sender: string,
): { subject: string; lines: string[] } {
  const fill = (t: string) =>
    t.replace(TOKEN, (all, key: string) =>
      key === "Vorname" ? to.firstName : key === "Nachname" ? to.lastName : key === "Absender" ? sender : all,
    );
  return {
    subject: fill(subject).replace(/[\r\n]+/g, " "),
    lines: [to.greeting, "", ...fill(body).split("\n"), "", "Viele Grüße", sender],
  };
}
