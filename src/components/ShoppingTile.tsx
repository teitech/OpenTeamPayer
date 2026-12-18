import { createAdminClient } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { portionText } from "@/lib/settings";
import { todayBerlin } from "@/lib/schedule";
import { berlinToUtcMs, fmtEventDate, fmtTime, isLocked, lockMs } from "@/lib/eventtime";
import { loadUpcoming } from "@/lib/events";
import { fmtDateTime } from "@/lib/format";
import { breakdownLabel, portionBreakdown, shoppingSummary } from "@/lib/shopping";
import { BuyerForm } from "@/components/BuyerForm";
import { CopyButton } from "@/components/CopyButton";

/** Einkaufs-Kachel für den nächsten Termin: Zahlen, Einkäufer, Wünsche. Eingetragene Einkäufer sehen sie groß und aufgeklappt. */
export async function ShoppingTile({ meId }: { meId: string }) {
  const admin = createAdminClient();
  const ps = (await getSettings()).portions;
  const now = Date.now();
  const ev = (await loadUpcoming(admin, todayBerlin())).find((e) => !e.cancelled && berlinToUtcMs(e.event_date, fmtTime(e.event_time)) > now);
  if (!ev) return null;

  const [{ data: rs }, { data: bs }, { data: people }] = await Promise.all([
    admin.from("event_responses").select("member_id, status, portions, comment").eq("event_id", ev.id),
    admin.from("event_buyers").select("member_id, comment").eq("event_id", ev.id),
    admin.from("profiles").select("id, first_name, last_name").eq("active", true),
  ]);
  const name = new Map((people ?? []).map((p) => [p.id, `${p.first_name} ${p.last_name}`]));
  const responses = rs ?? [];
  const yes = responses.filter((r) => r.status === "ja");
  const totalRolls = yes.reduce((s, r) => s + r.portions, 0);
  const noAnswer = (people ?? []).filter((p) => !responses.some((r) => r.member_id === p.id)).length;
  const buyers = bs ?? [];
  const iBuy = buyers.some((b) => b.member_id === meId);
  const locked = isLocked(ev);
  const breakdown = portionBreakdown(yes.map((r) => r.portions));
  const wishes = yes.filter((r) => r.comment).sort((a, b) => (name.get(a.member_id) ?? "").localeCompare(name.get(b.member_id) ?? ""));
  const buyerNames = buyers.map((b) => name.get(b.member_id)).filter(Boolean) as string[];
  const dateLabel = fmtEventDate(ev.event_date);

  return (
    <section
      className={`card space-y-3 border-l-4 ${iBuy ? "ring-2 ring-[var(--mint)]" : ""}`}
      style={{ borderLeftColor: "var(--mint)" }}
      aria-label="Einkauf für den nächsten Termin"
    >
      <div>
        <p className="text-mint font-bold">🛒 Einkauf{iBuy && <span className="badge ml-2">Du kaufst ein</span>}</p>
        <h2 className="text-xl font-bold">
          {ev.title} <span className="muted font-normal">· {dateLabel}, {fmtTime(ev.event_time)} Uhr</span>
        </h2>
      </div>

      <div className={`grid gap-3 ${ps.enabled ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <div>
          <p className="muted text-sm">Zusagen</p>
          <p className={`font-extrabold text-mint ${iBuy ? "text-4xl" : "text-3xl"}`}>{yes.length}</p>
        </div>
        {ps.enabled && (
          <div>
            <p className="muted text-sm">{ps.plural}</p>
            <p className={`font-extrabold text-mint ${iBuy ? "text-4xl" : "text-3xl"}`}>{totalRolls}</p>
          </div>
        )}
        <div>
          <p className="muted text-sm">Einkäufer</p>
          {buyerNames.length ? <p className="font-semibold">{buyerNames.join(", ")}</p> : <p className="text-danger font-semibold">noch niemand</p>}
        </div>
      </div>

      {noAnswer > 0 && !locked && (
        <p className="text-sm">
          ⏳ {noAnswer} {noAnswer === 1 ? "Person hat" : "Personen haben"} noch nicht geantwortet. Die Zahlen können sich noch ändern.
        </p>
      )}
      <p className="muted text-sm">
        {locked
          ? "Der Anmeldeschluss ist vorbei, die Zahlen sind endgültig."
          : ev.deadline_hours !== null
            ? `Anmeldeschluss: ${fmtDateTime(new Date(lockMs(ev)).toISOString())}. Bis dahin können sich die Zahlen ändern.`
            : "Antworten sind bis zum Beginn des Termins möglich, die Zahlen können sich also noch ändern."}
      </p>

      {buyers.length > 0 && buyers.some((b) => b.comment) && (
        <ul className="text-sm space-y-1">
          {buyers.filter((b) => b.comment).map((b) => (
            <li key={b.member_id}>
              <strong>{name.get(b.member_id)}:</strong> „{b.comment}“
            </li>
          ))}
        </ul>
      )}

      {buyers.length === 0 && (
        <div className="space-y-2 rounded-lg border border-[var(--card-border)] p-3">
          <p className="text-danger font-semibold">Hinweis: Es hat sich noch niemand als Einkäufer eingetragen. Kannst du übernehmen?</p>
          <BuyerForm eventId={ev.id} isBuyer={false} comment={null} />
        </div>
      )}

      <details open={iBuy}>
        <summary className="cursor-pointer font-semibold">Details für den Einkauf</summary>
        <div className="mt-3 space-y-3">
          {ps.enabled && <div>
            <h3 className="font-bold">{ps.plural} pro Person</h3>
            {breakdown.length ? (
              <ul className="list-disc pl-5 text-sm">
                {breakdown.map((b) => (
                  <li key={b.each}>{breakdownLabel(b, ps)}</li>
                ))}
              </ul>
            ) : (
              <p className="muted text-sm">Noch keine Zusagen.</p>
            )}
          </div>}
          <div>
            <h3 className="font-bold">Wünsche und Hinweise ({wishes.length})</h3>
            {wishes.length ? (
              <ul className="space-y-1 text-sm">
                {wishes.map((r) => (
                  <li key={r.member_id}>
                    {name.get(r.member_id)} {ps.enabled && <span className="muted">({portionText(r.portions, ps)})</span>}: „{r.comment}“
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted text-sm">Keine Kommentare der Zusagenden.</p>
            )}
          </div>
        </div>
      </details>

      <CopyButton label="Als Text kopieren" text={shoppingSummary(ev.title, dateLabel, yes.length, totalRolls, buyerNames, ps)} />
    </section>
  );
}
