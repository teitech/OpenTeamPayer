import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/db";
import { getSettings, loadEntries, loadNames, openBalance } from "@/lib/data";
import { fmtDate, fmtEuro } from "@/lib/format";
import { EntryTable } from "@/components/EntryTable";
import { SCHEDULE_LABELS, todayBerlin } from "@/lib/schedule";
import { CashChart } from "@/components/CashChart";
import type { DayNet } from "@/lib/cashchart";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import Link from "next/link";
import { createAdminClient } from "@/lib/db";
import { fmtEventDate, fmtTime, isLocked, needsBuyer } from "@/lib/eventtime";
import { loadUpcoming } from "@/lib/events";
import { ShoppingTile } from "@/components/ShoppingTile";

export default async function Dashboard() {
  const me = await requireUser();
  const db = await createClient();
  const [{ data: cash }, { data: history }, { data: expenses }, { data: team }, { data: announcement }, entries] = await Promise.all([
    db.rpc("cash_balance"),
    db.rpc("cash_history"),
    db.rpc("expense_list"),
    db.rpc("team_list"),
    db.from("announcement").select("title, body, expires_on").maybeSingle(),
    loadEntries(db, me.id),
  ]);
  const names = await loadNames(entries);
  const open = openBalance(entries);
  const adminDb = createAdminClient();
  const { features } = await getSettings();
  const upcoming = features.events ? (await loadUpcoming(adminDb, todayBerlin())).slice(0, 3) : [];
  const { data: myResponses } = upcoming.length
    ? await adminDb.from("event_responses").select("event_id, status").eq("member_id", me.id).in("event_id", upcoming.map((e) => e.id))
    : { data: [] };
  const { data: buyerRows } = upcoming.length
    ? await adminDb.from("event_buyers").select("event_id").in("event_id", upcoming.map((e) => e.id))
    : { data: [] };
  const buyerCount = (id: string) => (buyerRows ?? []).filter((b) => b.event_id === id).length;
  const answered = new Map((myResponses ?? []).map((r) => [r.event_id, r.status]));
  const mine = (team ?? []).find((t: { id: string }) => t.id === me.id);
  const overdueCount = (team ?? []).filter((t: { in_verzug: boolean }) => t.in_verzug).length;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Hallo {me.first_name} 👋</h1>
      {features.messages && announcement && (!announcement.expires_on || announcement.expires_on >= todayBerlin()) && (
        <AnnouncementBanner title={announcement.title} body={announcement.body} expiresOn={announcement.expires_on} />
      )}
      {features.events && <ShoppingTile meId={me.id} />}
      {upcoming.length > 0 && (
        <section className="card space-y-2" aria-label="Nächste Termine">
          <h2 className="text-xl font-bold">Nächste Termine</h2>
          <ul className="space-y-1">
            {upcoming.map((e) => {
              const a = answered.get(e.id);
              return (
                <li key={e.id}>
                  <strong>{e.title}</strong> · {fmtEventDate(e.event_date)}, {fmtTime(e.event_time)} Uhr ·{" "}
                  {e.cancelled ? <span className="text-danger font-semibold">fällt aus{e.cancel_reason ? `: ${e.cancel_reason}` : ""}</span> : <>
                  {needsBuyer(e, buyerCount(e.id), todayBerlin()) && <span className="text-danger font-semibold">🛒 Einkäufer fehlt! · </span>}
                  {a ? <span className="text-mint">{a === "ja" ? "du kommst" : "du kommst nicht"}</span> : isLocked(e) ? <span className="muted">Anmeldeschluss vorbei</span> : <span className="text-danger font-semibold">noch keine Antwort</span>}
                  </>}
                </li>
              );
            })}
          </ul>
          <Link href="/termine" className="btn btn-ghost">Zu den Terminen</Link>
        </section>
      )}
      <section className="grid gap-4 sm:grid-cols-2" aria-label="Kennzahlen">
        <div className="card">
          <p className="muted font-semibold">Kassenstand Teamkasse</p>
          <p className="text-4xl font-extrabold text-mint mt-1">{fmtEuro(Number(cash ?? 0))}</p>
          <p className="muted text-sm mt-1">{overdueCount > 0 ? `${overdueCount} Mitglied(er) im Zahlungsverzug` : "Niemand im Zahlungsverzug 🎉"}</p>
        </div>
        <div className="card">
          <p className="muted font-semibold">Mein Konto</p>
          <p className={`text-4xl font-extrabold mt-1 ${open > 0 ? "text-danger" : "text-mint"}`}>
            {open > 0 ? `${fmtEuro(open)} offen` : open < 0 ? `${fmtEuro(-open)} Guthaben` : "ausgeglichen"}
          </p>
          <p className="muted text-sm mt-1">
            {SCHEDULE_LABELS[me.schedule]}
            {me.next_due_date ? ` · nächste Fälligkeit ${fmtDate(me.next_due_date)}` : ""}
          </p>
          {mine?.in_verzug && <p className="badge badge-warn mt-2">⚠ Zahlung überfällig</p>}
        </div>
      </section>

      {history && (
        <details className="card group">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-xl font-bold">
              <span aria-hidden className="inline-block w-5 text-accent group-open:rotate-90 transition-transform">▸</span>
              Kassenverlauf
            </h2>
          </summary>
          <div className="mt-3">
            <CashChart
              days={(history as { day: string; net: number | string }[]).map((h) => ({ day: h.day, net: Number(h.net) })) satisfies DayNet[]}
              today={todayBerlin()}
            />
          </div>
        </details>
      )}

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Ausgaben der Kasse</h2>
        {(expenses ?? []).length === 0 ? (
          <p className="muted">Noch keine Ausgaben.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Datum</th><th>Wofür</th><th className="text-right">Betrag</th></tr>
            </thead>
            <tbody>
              {(expenses as { booking_date: string; note: string; amount: number }[]).slice(0, 15).map((x, i) => (
                <tr key={i}>
                  <td>{fmtDate(x.booking_date)}</td>
                  <td>{x.note}</td>
                  <td className="text-right font-semibold">{fmtEuro(Number(x.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Meine Buchungen</h2>
        <EntryTable entries={entries} names={names} initialCount={5} showFilter={false} />
      </section>
    </div>
  );
}
