import { requireUser, requireFeature } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { todayBerlin } from "@/lib/schedule";
import { cups, rankStandings } from "@/lib/ranking";
import { berlinToUtcMs, fmtEventDate, fmtTime } from "@/lib/eventtime";
import { fmtDate } from "@/lib/format";
import { Field, Form } from "@/components/Form";
import { adjustPoints, closeSeason, confirmShopping, saveReward } from "@/app/actions/ranking";

const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export default async function Ranking({ searchParams }: PageProps<"/ranking">) {
  await requireFeature("ranking");
  const me = await requireUser();
  const staff = me.role !== "mitglied";
  const admin = createAdminClient();
  const thisYear = Number(todayBerlin().slice(0, 4));
  const { jahr } = await searchParams;
  const parsed = Number(Array.isArray(jahr) ? jahr[0] : jahr);
  const season = Number.isInteger(parsed) && parsed >= 2020 && parsed <= thisYear ? parsed : thisYear;

  const [{ data: pts }, { data: people }, { data: reward }, { data: winners }, { data: seasonRows }] = await Promise.all([
    admin.from("shopping_points").select("id, member_id, points, kind, event_title, event_date, note, created_at").eq("season", season).order("created_at", { ascending: false }),
    admin.from("profiles").select("id, first_name, last_name").eq("active", true),
    admin.from("ranking_reward").select("reward").eq("season", season).maybeSingle(),
    admin.from("ranking_winners").select("season, place, member_name, points").order("season", { ascending: false }).order("place"),
    admin.from("shopping_points").select("season"),
  ]);
  const name = new Map((people ?? []).map((p) => [p.id, `${p.first_name} ${p.last_name}`]));
  const sums = new Map<string, number>();
  for (const p of pts ?? []) sums.set(p.member_id, (sums.get(p.member_id) ?? 0) + p.points);
  const standings = rankStandings((people ?? []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, points: sums.get(p.id) ?? 0 })));
  const years = [...new Set([thisYear, ...(seasonRows ?? []).map((r) => r.season)])].sort((a, b) => b - a);

  // Offene Einkäufe zum Bestätigen (nur Admin/Kassenwart): Termine, die schon begonnen haben
  let pending: { event_id: string; member_id: string; title: string; date: string; time: string; created_at: string; comment: string | null }[] = [];
  if (staff) {
    const { data: bs } = await admin.from("event_buyers").select("event_id, member_id, comment, created_at");
    const evIds = [...new Set((bs ?? []).map((b) => b.event_id))];
    const { data: evs } = evIds.length ? await admin.from("events").select("id, title, event_date, event_time").eq("cancelled", false).in("id", evIds) : { data: [] };
    const evMap = new Map((evs ?? []).map((e) => [e.id, e]));
    pending = (bs ?? [])
      .map((b) => ({ b, e: evMap.get(b.event_id) }))
      .filter(({ e }) => e && berlinToUtcMs(e.event_date, fmtTime(e.event_time)) <= Date.now())
      .map(({ b, e }) => ({ event_id: b.event_id, member_id: b.member_id, title: e!.title, date: e!.event_date, time: e!.event_time, created_at: b.created_at, comment: b.comment }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Ranking ☕</h1>

      <section className="card space-y-2">
        <p>
          Wer einkauft, sammelt Kaffeetassen: <strong>1 Punkt</strong> pro Einkauf. Springt jemand kurzfristig ein, weil sich einen Tag vorher noch niemand eingetragen hat,
          gibt es <strong>2 Punkte</strong>. Der Punkt kommt erst, nachdem Admin oder Kassenwart den Einkauf nach dem Termin bestätigt haben. Alle Mitglieder nehmen teil.
          Das Ranking gilt für ein Kalenderjahr. Alle Mitglieder sehen die Namen und Punkte.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Jahr wählen">
          {years.map((y) => (
            <a key={y} href={`/ranking?jahr=${y}`} className={`btn ${y === season ? "" : "btn-ghost"}`} aria-current={y === season ? "page" : undefined}>
              {y}
            </a>
          ))}
        </div>
      </section>

      <section className="card space-y-2" style={{ borderLeft: "4px solid var(--mint)" }}>
        <h2 className="text-xl font-bold">🎁 Belohnung {season}</h2>
        {reward ? <p className="whitespace-pre-wrap">{reward.reward}</p> : <p className="muted">Noch keine Belohnung eingetragen.</p>}
        {staff && (
          <details>
            <summary className="muted cursor-pointer text-sm">Belohnung eintragen oder ändern (Admin/Kassenwart)</summary>
            <div className="mt-3">
              <Form action={saveReward} submit="Speichern" keepValues>
                <input type="hidden" name="season" value={season} />
                <Field label="Belohnung (leer = entfernen)" name="reward" required={false} defaultValue={reward?.reward ?? ""} hint="z. B. Die ersten drei werden von den Meistern zum Essen eingeladen." />
              </Form>
            </div>
          </details>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Rangliste {season}</h2>
        <ol className="space-y-2">
          {standings.map((s) => {
            const entries = (pts ?? []).filter((p) => p.member_id === s.id);
            return (
              <li key={s.id}>
                <details>
                  <summary className="cursor-pointer flex flex-wrap items-baseline gap-x-3">
                    <span className="w-10 font-bold">{s.points <= 0 ? "–" : MEDAL[s.place] ?? `${s.place}.`}</span>
                    <span className={`font-semibold ${s.id === me.id ? "text-mint" : ""}`}>{s.name}{s.id === me.id ? " (du)" : ""}</span>
                    <span className="text-lg" aria-label={`${s.points} Punkte`}>{cups(s.points)}</span>
                    <span className="muted text-sm">{s.points} {s.points === 1 ? "Punkt" : "Punkte"}</span>
                  </summary>
                  <ul className="mt-1 ml-10 space-y-1 text-sm">
                    {entries.map((p) => (
                      <li key={p.id}>
                        {p.points > 0 ? "+" : ""}{p.points} ·{" "}
                        {p.kind === "einkauf" ? <>Einkauf {p.event_title} ({fmtDate(p.event_date)}){p.note && <span className="muted"> · {p.note}</span>}</> : <>Korrektur durch Admin oder Kassenwart{staff && p.note ? <span className="muted"> · {p.note}</span> : null}</>}
                      </li>
                    ))}
                    {entries.length === 0 && <li className="muted">Noch keine Punkte.</li>}
                  </ul>
                </details>
              </li>
            );
          })}
        </ol>
      </section>

      {staff && (
        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Einkäufe bestätigen ({pending.length})</h2>
          <p className="muted text-sm">
            Hier stehen eingetragene Einkäufer von Terminen, die schon begonnen haben. Bestätige, wenn der Einkauf wirklich erledigt wurde. Einträge ohne Bestätigung verfallen nach
            30 Tagen. Eigene Einkäufe bestätigt eine andere Person.
          </p>
          {pending.map((p) => (
            <div key={`${p.event_id}-${p.member_id}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
              <p>
                <strong>{name.get(p.member_id) ?? "Mitglied"}</strong> · {p.title}, {fmtEventDate(p.date)}, {fmtTime(p.time)} Uhr
                {p.comment && <span className="muted block text-sm">„{p.comment}“</span>}
              </p>
              {p.member_id === me.id ? (
                <span className="muted text-sm">Bestätigt eine andere Person.</span>
              ) : (
                <div className="flex gap-2">
                  <Form action={confirmShopping} submit="Einkauf erledigt" className="space-y-0">
                    <input type="hidden" name="event_id" value={p.event_id} />
                    <input type="hidden" name="member_id" value={p.member_id} />
                    <input type="hidden" name="decision" value="confirm" />
                  </Form>
                  <Form action={confirmShopping} submit="Nicht durchgeführt" className="space-y-0">
                    <input type="hidden" name="event_id" value={p.event_id} />
                    <input type="hidden" name="member_id" value={p.member_id} />
                    <input type="hidden" name="decision" value="reject" />
                  </Form>
                </div>
              )}
            </div>
          ))}
          {pending.length === 0 && <p className="muted">Nichts zu bestätigen.</p>}
        </section>
      )}

      {staff && (
        <>
          <section className="card space-y-3">
            <h2 className="text-xl font-bold">Punkte korrigieren (Admin/Kassenwart)</h2>
            <p className="muted text-sm">Ergänzt oder zieht Punkte im aktuellen Jahr ab. Die Begründung sehen nur Admin und Kassenwart, die Mitglieder sehen nur „Korrektur durch Admin oder Kassenwart“. Eigene Punkte ändert eine andere Person.</p>
            <Form action={adjustPoints} submit="Korrigieren">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label" htmlFor="member_id">Mitglied</label>
                  <select id="member_id" name="member_id" className="input" required defaultValue="">
                    <option value="" disabled>Bitte wählen …</option>
                    {[...name.entries()].filter(([id]) => id !== me.id).sort((a, b) => a[1].localeCompare(b[1], "de")).map(([id, n]) => (
                      <option key={id} value={id}>{n}</option>
                    ))}
                  </select>
                </div>
                <Field label="Punkte (z. B. -2 oder 1)" name="points" type="number" />
                <Field label="Begründung" name="note" />
              </div>
            </Form>
          </section>

          <section className="card space-y-3">
            <h2 className="text-xl font-bold">Jahr abschließen (Admin/Kassenwart)</h2>
            <p className="muted text-sm">Hält die ersten drei (bei Gleichstand auch mehr) als Gewinner fest. Das Ranking des neuen Jahres beginnt automatisch bei 0.</p>
            <Form action={closeSeason} submit="Gewinner festhalten">
              <Field label="Jahr" name="season" type="number" defaultValue={season} />
            </Form>
          </section>
        </>
      )}

      {(winners ?? []).length > 0 && (
        <section className="card space-y-3">
          <h2 className="text-xl font-bold">🏆 Gewinner früherer Jahre</h2>
          {[...new Set((winners ?? []).map((w) => w.season))].map((y) => (
            <div key={y}>
              <h3 className="font-bold">{y}</h3>
              <ul className="text-sm">
                {(winners ?? []).filter((w) => w.season === y).map((w, i) => (
                  <li key={i}>{MEDAL[w.place] ?? `${w.place}.`} {w.member_name} · {w.points} {w.points === 1 ? "Punkt" : "Punkte"}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
