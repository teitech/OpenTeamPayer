"use client";

import { useState } from "react";
import { fmtDate, fmtDateTime, fmtEuro, LEDGER_LABELS } from "@/lib/format";
import { ReverseForm } from "./ReverseForm";

export type EntryRow = {
  id: string;
  type: string;
  amount: number;
  booking_date: string;
  due_date: string | null;
  note: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  reverses_id: string | null;
  created_by: string | null;
  created_at: string | null;
};

/** Buchungsarten, bei denen „Gebucht von“ angezeigt wird (Zahlungen zeigen schon „Bestätigt durch“). */
const SHOW_BOOKER = new Set(["gutschrift", "belastung", "storno"]);

const FILTERS = [
  { key: "alle", label: "Alle", types: null },
  { key: "zahlungen", label: "Zahlungen", types: ["zahlung"] },
  { key: "forderungen", label: "Forderungen", types: ["forderung"] },
  { key: "gutschriften", label: "Gutschriften / Auszahlungen", types: ["gutschrift", "belastung"] },
] as const;

type Row = { entry: EntryRow; storno: EntryRow | null };

/** Eine stornierte Buchung und ihr Storno werden zu einer Zeile zusammengefasst. */
function buildRows(entries: EntryRow[]): Row[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const stornoOf = new Map<string, EntryRow>();
  for (const e of entries) if (e.type === "storno" && e.reverses_id && byId.has(e.reverses_id)) stornoOf.set(e.reverses_id, e);
  const merged = new Set([...stornoOf.values()].map((s) => s.id));
  return entries.filter((e) => !merged.has(e.id)).map((e) => ({ entry: e, storno: stornoOf.get(e.id) ?? null }));
}

export function EntryTable({
  entries,
  names,
  canReverse = false,
  initialCount = 10,
  showFilter = true,
}: {
  entries: EntryRow[];
  names: Record<string, string>;
  canReverse?: boolean;
  /** So viele Buchungen sind zuerst sichtbar, der Rest klappt per Knopf auf. */
  initialCount?: number;
  showFilter?: boolean;
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("alle");
  const [all, setAll] = useState(false);
  if (entries.length === 0) return <p className="muted">Noch keine Buchungen.</p>;

  const types = FILTERS.find((f) => f.key === filter)?.types ?? null;
  const rows = buildRows(entries).filter((r) => !types || (types as readonly string[]).includes(r.entry.type));
  const visible = all ? rows : rows.slice(0, initialCount);

  return (
    <div className="space-y-3">
      {showFilter && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Buchungen filtern">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              className={filter === f.key ? "btn" : "btn btn-ghost"}
              onClick={() => {
                setFilter(f.key);
                setAll(false);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      {rows.length === 0 && <p className="muted">Keine Buchungen dieser Art.</p>}
      <ul>
        {visible.map(({ entry: e, storno }) => {
          const cancelled = !!storno;
          return (
            <li key={e.id} className="border-t border-[var(--card-border)] py-3 first:border-t-0">
              <div className={`flex items-baseline justify-between gap-3 ${cancelled ? "opacity-60" : ""}`}>
                <div className="min-w-0">
                  <span className="muted">{fmtDate(e.booking_date)}</span> · <span className="font-semibold">{LEDGER_LABELS[e.type] ?? e.type}</span>
                  {e.type === "forderung" && e.due_date && e.due_date !== e.booking_date && <span className="muted text-sm"> · fällig {fmtDate(e.due_date)}</span>}
                  {e.type === "belastung" && e.due_date && <span className="muted text-sm"> · Rückzahlung bis {fmtDate(e.due_date)}</span>}
                  {cancelled && <span className="badge ml-2">storniert</span>}
                </div>
                {/* Mitglieds-Sicht: positiv = offen, negativ = bezahlt/gutgeschrieben */}
                <div className={`font-semibold whitespace-nowrap ${e.amount < 0 ? "text-mint" : ""} ${cancelled ? "line-through" : ""}`}>
                  {e.amount > 0 ? "+" : ""}
                  {fmtEuro(e.amount)}
                </div>
              </div>
              <div className={`text-sm space-y-0.5 ${cancelled ? "opacity-60" : ""}`}>
                {e.note && <div>{e.note}</div>}
                {e.type === "zahlung" && e.confirmed_at && (
                  <div className="text-mint font-semibold">
                    ✔ Bestätigt am {fmtDateTime(e.confirmed_at)}
                    {e.confirmed_by && names[e.confirmed_by] ? ` durch ${names[e.confirmed_by]}` : ""}
                  </div>
                )}
                {SHOW_BOOKER.has(e.type) && e.created_by && names[e.created_by] && (
                  <div className="muted">
                    Gebucht von {names[e.created_by]}
                    {e.created_at ? `, ${fmtDateTime(e.created_at)}` : ""}
                  </div>
                )}
              </div>
              {storno && (
                <div className="text-sm muted mt-0.5">
                  Storniert am {fmtDate(storno.booking_date)}
                  {storno.created_by && names[storno.created_by] ? ` durch ${names[storno.created_by]}` : ""}
                  {storno.note ? `: ${storno.note}` : ""}
                </div>
              )}
              {canReverse && e.type !== "storno" && !cancelled && (
                <div className="mt-1">
                  <ReverseForm id={e.id} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!all && rows.length > initialCount && (
        <button type="button" className="btn btn-ghost" onClick={() => setAll(true)}>
          Ältere Buchungen anzeigen ({rows.length - initialCount})
        </button>
      )}
      {all && rows.length > initialCount && (
        <button type="button" className="btn btn-ghost" onClick={() => setAll(false)}>
          Weniger anzeigen
        </button>
      )}
    </div>
  );
}
