/** Aktive Bekanntmachung für alle Mitglieder (reiner Text, Zeilenumbrüche bleiben erhalten). */
export function AnnouncementBanner({ title, body, expiresOn }: { title?: string | null; body: string; expiresOn?: string | null }) {
  return (
    <section className="card border-l-4" style={{ borderLeftColor: "var(--mint)" }} role="region" aria-label="Bekanntmachung">
      <p className="text-mint font-bold">📢 {title || "Bekanntmachung"}</p>
      <p className="mt-1 whitespace-pre-wrap">{body}</p>
      {expiresOn && <p className="muted text-sm mt-2">Gilt bis {expiresOn.split("-").reverse().join(".")}</p>}
    </section>
  );
}
