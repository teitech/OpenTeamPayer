import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";

const LABELS: Record<string, string> = {
  mitglied_angelegt: "Mitglied angelegt",
  mitglied_geaendert: "Mitglied geändert",
  rolle_geaendert: "Rolle geändert",
  mitglied_deaktiviert: "Mitglied deaktiviert",
  mitglied_geloescht: "Mitglied gelöscht",
  mitglied_anonymisiert: "Mitglied anonymisiert",
  passwort_zurueckgesetzt: "Passwort zurückgesetzt",
  passwort_geaendert: "Eigenes Passwort geändert",
  email_geaendert: "E-Mail-Adresse geändert",
  zwei_faktor_an: "Zwei-Faktor-Anmeldung eingeschaltet",
  zwei_faktor_aus: "Zwei-Faktor-Anmeldung ausgeschaltet",
  zwei_faktor_zurueckgesetzt: "Zwei-Faktor-Anmeldung zurückgesetzt",
  wiederherstellungscodes_neu: "Neue Wiederherstellungscodes",
  storno: "Storno",
  einstellungen_geaendert: "Einstellungen geändert",
  rundmail_gesendet: "Rundmail gesendet",
};
const ROLES: Record<string, string> = { admin: "Admin", kassenwart: "Kassenwart", mitglied: "Teammitglied" };

function detailText(action: string, d: Record<string, unknown> | null): string {
  if (!d) return "";
  if (action === "rolle_geaendert") return `${ROLES[String(d.von)] ?? d.von} → ${ROLES[String(d.an)] ?? d.an}`;
  if (action === "mitglied_angelegt") return `als ${ROLES[String(d.rolle)] ?? d.rolle}`;
  if (action === "einstellungen_geaendert") return String(d.geaendert ?? "");
  if (action === "rundmail_gesendet") return `an ${d.empfaenger ?? 0} Mitglieder${Number(d.fehlgeschlagen) ? `, ${d.fehlgeschlagen} fehlgeschlagen` : ""}`;
  if (action === "storno") return `Grund: ${d.grund ?? ""}`;
  if (action === "passwort_geaendert" && d.ueber) return "über „Passwort vergessen“";
  if (action === "zwei_faktor_aus" && d.neu_einrichten) return "zum Neu-Einrichten";
  return "";
}

export default async function Protokoll() {
  await requireAdmin();
  const rows = await sql()`
    select a.created_at, a.action, a.details,
      coalesce(pa.first_name || ' ' || pa.last_name, case when a.actor_id is null then 'System' else 'gelöschtes Konto' end) as actor,
      coalesce(pt.first_name || ' ' || pt.last_name, case when a.target_id is null then '' else 'gelöschtes Konto' end) as target
    from public.audit_log a
    left join public.profiles pa on pa.id = a.actor_id
    left join public.profiles pt on pt.id = a.target_id
    order by a.created_at desc limit 300`;
  const fmt = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Protokoll</h1>
      <section className="card space-y-3">
        <p className="muted text-sm">
          Wichtige Änderungen an Konten, Rechten und Buchungen (die letzten 300). Einträge lassen sich nicht ändern oder löschen.
          Zahlungen und Buchungen selbst stehen im Kassenbuch und auf den Mitgliederseiten.
        </p>
        {rows.length === 0 ? (
          <p className="muted">Noch keine Einträge.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left muted">
                  <th className="py-1 pr-3">Zeit</th>
                  <th className="py-1 pr-3">Wer</th>
                  <th className="py-1 pr-3">Was</th>
                  <th className="py-1 pr-3">Betrifft</th>
                  <th className="py-1">Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-muted/20">
                    <td className="py-1 pr-3 whitespace-nowrap">{fmt(r.created_at)}</td>
                    <td className="py-1 pr-3">{r.actor}</td>
                    <td className="py-1 pr-3">{LABELS[r.action] ?? r.action}</td>
                    <td className="py-1 pr-3">{r.target === r.actor ? "sich selbst" : r.target}</td>
                    <td className="py-1">{detailText(r.action, r.details)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
