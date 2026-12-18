import Link from "next/link";
import { holidayName } from "@/lib/holidays";
import { getSettings } from "@/lib/data";
import { portionText } from "@/lib/settings";
import { requireUser, requireFeature } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { todayBerlin } from "@/lib/schedule";
import { fmtEventDate, fmtTime, isLocked, lockMs, needsBuyer } from "@/lib/eventtime";
import { loadUpcoming, type ResponseRow } from "@/lib/events";
import { fmtDateTime } from "@/lib/format";
import { ResponseForm } from "@/components/ResponseForm";
import { BuyerForm } from "@/components/BuyerForm";
import { CancelForm } from "@/components/CancelForm";
import { Field, Form } from "@/components/Form";
import { setDeadline } from "@/app/actions/events";

export default async function Termine() {
  await requireFeature("events");
  const me = await requireUser();
  const staff = me.role !== "mitglied";
  const admin = createAdminClient();
  const { holidayRegion, portions: ps } = await getSettings();
  const events = await loadUpcoming(admin, todayBerlin());
  const ids = events.map((e) => e.id);
  const [{ data: bs }, { data: rs }, { data: people }] = await Promise.all([
    ids.length ? admin.from("event_buyers").select("event_id, member_id, comment").in("event_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? admin.from("event_responses").select("event_id, member_id, status, portions, comment").in("event_id", ids) : Promise.resolve({ data: [] }),
    admin.from("profiles").select("id, first_name, last_name").eq("active", true).order("last_name").order("first_name"),
  ]);
  const responses = (rs ?? []) as ResponseRow[];
  const buyers = (bs ?? []) as { event_id: string; member_id: string; comment: string | null }[];
  const today = todayBerlin();
  const team = (people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}` }));

  // Nur der nächste (nicht abgesagte) Termin ist aufgeklappt, die anderen lassen sich von Hand öffnen.
  const firstOpen = events.findIndex((e) => !e.cancelled);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Termine</h1>
        {staff && <Link href="/termine/verwalten" className="btn btn-ghost">Termine verwalten</Link>}
      </div>
      <section className="card">
        <p className="muted text-sm">
          Melde dich hier zu den nächsten Terminen an oder ab, damit die Einkäufer die Menge kennen. Alle Teammitglieder sehen, wer zu- oder abgesagt hat und wer noch nicht
          geantwortet hat, auch die Kommentare. Die Antworten werden einen Tag nach dem Termin gelöscht, es bleibt nur die Zahl.
        </p>
      </section>

      {events.length === 0 && <p className="muted">Zurzeit gibt es keine Termine.</p>}

      {events.map((e, idx) => {
        const rows = responses.filter((r) => r.event_id === e.id);
        const byMember = new Map(rows.map((r) => [r.member_id, r]));
        const yes = team.filter((t) => byMember.get(t.id)?.status === "ja");
        const no = team.filter((t) => byMember.get(t.id)?.status === "nein");
        const open = team.filter((t) => !byMember.has(t.id));
        const portions = yes.reduce((s, t) => s + (byMember.get(t.id)?.portions ?? 0), 0);
        const locked = isLocked(e);
        const mine = byMember.get(me.id);
        const evBuyers = buyers.filter((b) => b.event_id === e.id);
        const myBuyer = evBuyers.find((b) => b.member_id === me.id);
        const buyerNames = evBuyers.map((b) => team.find((t) => t.id === b.member_id)?.name).filter(Boolean) as string[];
        const missing = needsBuyer(e, evBuyers.length, today);
        const holiday = holidayName(e.event_date, holidayRegion);
        return (
          <details key={e.id} open={idx === firstOpen} className="card group">
            <summary className="cursor-pointer list-none space-y-1 [&::-webkit-details-marker]:hidden">
              <h2 className="text-xl font-bold">
                <span aria-hidden className="inline-block w-5 text-accent group-open:rotate-90 transition-transform">▸</span>
                {e.title} <span className="muted font-normal">· {fmtEventDate(e.event_date)}, {fmtTime(e.event_time)} Uhr</span>
                {e.cancelled && <span className="badge ml-2">fällt aus{e.cancel_reason ? `: ${e.cancel_reason}` : ""}</span>}
              </h2>
              {staff && !e.cancelled && holiday && <p className="text-sm pl-5 text-danger font-semibold">📅 Feiertag: {holiday}. Termin absagen?</p>}
              {!e.cancelled && (
                <p className="text-sm pl-5">
                  <span className="text-mint font-semibold">{yes.length} zugesagt</span> · {no.length} abgesagt · <span className={open.length ? "text-danger" : ""}>{open.length} ohne Antwort</span> · {ps.enabled && <>{portionText(portions, ps)} ·{" "}</>}
                  {mine ? (
                    <span className="text-mint">du: {mine.status === "ja" ? "kommst" : "kommst nicht"}</span>
                  ) : locked ? (
                    <span className="muted">Anmeldeschluss vorbei</span>
                  ) : (
                    <span className="text-danger font-semibold">du: noch keine Antwort</span>
                  )}
                </p>
              )}
              {!e.cancelled && (
                <p className="text-sm pl-5">
                  🛒 {buyerNames.length ? <>Einkauf: <strong>{buyerNames.join(", ")}</strong></> : missing ? <span className="text-danger font-semibold">Hinweis: Noch kein Einkäufer eingetragen!</span> : <span className="muted">Einkauf: noch niemand</span>}
                </p>
              )}
            </summary>
            <div className="mt-3 space-y-3">
              {e.note && <p className="whitespace-pre-wrap">{e.note}</p>}

            {e.cancelled ? (
              <p className="muted">Dieser Termin fällt aus{e.cancel_reason ? ` (${e.cancel_reason})` : ""}.</p>
            ) : (
              <>
                {!mine && !locked && <p className="text-danger font-semibold">Du hast noch nicht geantwortet.</p>}
                {mine && <p className="muted">Deine Antwort: {mine.status === "ja" ? (ps.enabled ? `Ich komme (${portionText(mine.portions, ps)})` : "Ich komme") : "Ich komme nicht"}</p>}
                {locked ? (
                  <p className="muted">Der Anmeldeschluss ist vorbei. Änderungen übernehmen Admin oder Kassenwart.</p>
                ) : (
                  <>
                    {e.deadline_hours !== null && <p className="muted text-sm">Anmeldeschluss: {fmtDateTime(new Date(lockMs(e)).toISOString())}</p>}
                    <ResponseForm eventId={e.id} mine={mine} portions={ps} />
                  </>
                )}

                <div className="space-y-2 rounded-lg border border-[var(--card-border)] p-3">
                  <h3 className="font-bold">🛒 Einkauf</h3>
                  {missing && <p className="text-danger font-semibold">Hinweis: Für diesen Termin hat sich noch niemand als Einkäufer gemeldet. Kannst du übernehmen?{staff && <> <a href={`#absagen-${e.id}`} className="underline">Termin absagen</a></>}</p>}
                  {evBuyers.length > 0 && (
                    <ul className="text-sm space-y-1">
                      {evBuyers.map((b) => (
                        <li key={b.member_id}>
                          {team.find((t) => t.id === b.member_id)?.name}
                          {b.comment && <span className="muted block">„{b.comment}“</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <BuyerForm eventId={e.id} isBuyer={!!myBuyer} comment={myBuyer?.comment ?? null} />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <h3 className="font-bold text-mint">Zugesagt ({yes.length})</h3>
                    <ul className="space-y-1 text-sm">
                      {yes.map((t) => (
                        <li key={t.id}>
                          {t.name} {ps.enabled && <span className="muted">· {byMember.get(t.id)!.portions}</span>}
                          {byMember.get(t.id)!.comment && <span className="muted block">„{byMember.get(t.id)!.comment}“</span>}
                        </li>
                      ))}
                      {yes.length === 0 && <li className="muted">niemand</li>}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold">Abgesagt ({no.length})</h3>
                    <ul className="space-y-1 text-sm">
                      {no.map((t) => (
                        <li key={t.id}>
                          {t.name}
                          {byMember.get(t.id)!.comment && <span className="muted block">„{byMember.get(t.id)!.comment}“</span>}
                        </li>
                      ))}
                      {no.length === 0 && <li className="muted">niemand</li>}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold text-danger">Noch keine Antwort ({open.length})</h3>
                    <ul className="space-y-1 text-sm">
                      {open.map((t) => (
                        <li key={t.id}>⏳ {t.name}</li>
                      ))}
                      {open.length === 0 && <li className="muted">alle haben geantwortet 🎉</li>}
                    </ul>
                  </div>
                </div>

                {staff && (
                  <details>
                    <summary className="muted cursor-pointer text-sm">Für ein anderes Mitglied eintragen (Admin/Kassenwart)</summary>
                    <div className="mt-3">
                      <ResponseForm eventId={e.id} members={team} portions={ps} />
                    </div>
                  </details>
                )}
              </>
            )}
            {staff && !e.cancelled && (
              <div className="space-y-2 rounded-lg border border-[var(--card-border)] p-3">
                <h3 className="font-bold">Anmeldeschluss ändern (Admin/Kassenwart)</h3>
                <p className="muted text-sm">
                  Aktuell: {e.deadline_hours === null ? "bis zum Beginn" : `${e.deadline_hours} Std. vor Beginn`} ({locked ? "Anmeldeschluss ist vorbei" : `bis ${fmtDateTime(new Date(lockMs(e)).toISOString())}`}).
                  Gilt nur für diesen Termin. Mit 0 oder leer ist die Anmeldung bis zum Beginn offen, auch wenn der Schluss schon vorbei war. Es wird keine Mail verschickt.
                </p>
                <Form action={setDeadline} submit="Anmeldeschluss speichern" keepValues>
                  <input type="hidden" name="id" value={e.id} />
                  <Field label="Stunden vor Beginn (leer = bis zum Beginn)" name="deadline_hours" type="number" required={false} defaultValue={e.deadline_hours === null ? "" : String(e.deadline_hours)} />
                </Form>
              </div>
            )}
            {staff && (
              <div className="space-y-2 rounded-lg border border-[var(--card-border)] p-3">
                <h3 className="font-bold">Termin absagen (Admin/Kassenwart)</h3>
                <CancelForm eventId={e.id} cancelled={e.cancelled} reason={e.cancel_reason} holiday={holiday} />
              </div>
            )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
