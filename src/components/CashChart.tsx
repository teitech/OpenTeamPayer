"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtDate, fmtEuro } from "@/lib/format";
import { RANGES, buildSeries, dayNumber, niceTicks, type DayNet, type RangeKey } from "@/lib/cashchart";

const HEIGHT = 240;
const M = { t: 14, r: 16, b: 32, l: 66 };

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtEuro(Math.abs(n))}`;

/** Kassenstand im Zeitverlauf (Stufenlinie), Zeitraum wählbar. Zeigt nur Tagessummen – keine Personen. */
export function CashChart({ days, today }: { days: DayNet[]; today: string }) {
  const [range, setRange] = useState<RangeKey>("6m");
  const [active, setActive] = useState<number | null>(null);
  const [width, setWidth] = useState(640);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(260, Math.floor(el.getBoundingClientRect().width)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series = useMemo(() => buildSeries(days, range, today), [days, range, today]);
  const { points, start, end } = series;

  const geo = useMemo(() => {
    const values = points.map((p) => p.value);
    const lo = Math.min(0, ...values);
    const rawHi = Math.max(0, ...values);
    const hi = rawHi + (rawHi - lo || 1) * 0.08;
    const iw = width - M.l - M.r;
    const ih = HEIGHT - M.t - M.b;
    const d0 = dayNumber(start);
    const span = dayNumber(end) - d0;
    const x = (iso: string) => M.l + (span === 0 ? iw / 2 : ((dayNumber(iso) - d0) / span) * iw);
    const y = (v: number) => M.t + ih - ((v - lo) / (hi - lo)) * ih;
    return { lo, hi, iw, ih, d0, span, x, y, ticks: niceTicks(lo, hi, 4) };
  }, [points, start, end, width]);

  if (days.length === 0) {
    return <p className="muted">Noch keine Kassenbuchungen. Der Verlauf erscheint nach der ersten Buchung.</p>;
  }

  const { x, y, ticks } = geo;
  const baseY = y(0);
  let line = `M ${x(points[0].date)} ${y(points[0].value)}`;
  for (let i = 1; i < points.length; i++) {
    line += ` L ${x(points[i].date)} ${y(points[i - 1].value)} L ${x(points[i].date)} ${y(points[i].value)}`;
  }
  const area = `${line} L ${x(points[points.length - 1].date)} ${baseY} L ${x(points[0].date)} ${baseY} Z`;

  const xLabelCount = width < 480 ? 3 : 5;
  const xLabels = Array.from({ length: xLabelCount }, (_, i) => {
    const f = i / (xLabelCount - 1);
    const dn = geo.d0 + Math.round(geo.span * f);
    const iso = new Date(dn * 86400000).toISOString().slice(0, 10);
    return { iso, px: M.l + (geo.span === 0 ? geo.iw / 2 : f * geo.iw), anchor: i === 0 ? "start" : i === xLabelCount - 1 ? "end" : "middle" } as const;
  });
  const tickFmt = (v: number) =>
    new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: ticks.length > 1 && Math.abs(ticks[1] - ticks[0]) < 1 ? 2 : 0 }).format(v);

  const nearest = (px: number) => {
    let best = 0;
    let bestDist = Infinity;
    points.forEach((p, i) => {
      const dist = Math.abs(x(p.date) - px);
      if (dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    return best;
  };

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setActive(nearest(e.clientX - rect.left + M.l));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const cur = active ?? points.length - 1;
      setActive(Math.min(points.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1))));
    } else if (e.key === "Escape") setActive(null);
  };

  const a = active !== null ? points[active] : null;
  const change = series.endValue - series.startValue;
  const tipLeft = a ? Math.min(Math.max(x(a.date) - 85, 4), width - 174) : 0;
  // Infofeld auf die Seite ohne Linie setzen: liegt der Punkt oben, kommt es unten und umgekehrt
  const tipTop = a && y(a.value) < M.t + geo.ih / 2 ? M.t + geo.ih - 78 : 4;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Zeitraum wählen">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            aria-pressed={range === r.key}
            className={`btn ${range === r.key ? "" : "btn-ghost"}`}
            onClick={() => {
              setRange(r.key);
              setActive(null);
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      <p className="muted text-sm">
        Zeitraum {fmtDate(start)} bis {fmtDate(end)} · Veränderung{" "}
        <strong className="text-fg">{signed(change)}</strong>
      </p>

      <div
        ref={wrapRef}
        className="relative outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => active === null && setActive(points.length - 1)}
        onBlur={() => setActive(null)}
        aria-label="Diagramm Kassenstand. Mit den Pfeiltasten links und rechts einzelne Werte ansehen."
      >
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Kassenstand von ${fmtEuro(series.startValue)} am ${fmtDate(start)} auf ${fmtEuro(series.endValue)} am ${fmtDate(end)}`}
          className="block"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} stroke="var(--card-border)" strokeWidth={1} />
              <text x={M.l - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={14} fill="var(--muted)">
                {tickFmt(t)}
              </text>
            </g>
          ))}
          {xLabels.map((l, i) => (
            <text key={i} x={l.px} y={HEIGHT - 8} textAnchor={l.anchor} fontSize={14} fill="var(--muted)">
              {fmtDate(l.iso).slice(0, 6) + fmtDate(l.iso).slice(8)}
            </text>
          ))}
          <path d={area} fill="var(--mint)" fillOpacity={0.1} />
          <path d={line} fill="none" stroke="var(--mint)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {a && (
            <g pointerEvents="none">
              <line x1={x(a.date)} x2={x(a.date)} y1={M.t} y2={M.t + geo.ih} stroke="var(--muted)" strokeWidth={1} />
              <circle cx={x(a.date)} cy={y(a.value)} r={5} fill="var(--mint)" stroke="var(--bg)" strokeWidth={2} />
            </g>
          )}
          <rect
            x={M.l}
            y={M.t}
            width={geo.iw}
            height={geo.ih}
            fill="transparent"
            style={{ touchAction: "pan-y" }}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
          />
        </svg>
        {a && (
          <div
            className="card pointer-events-none absolute text-sm shadow-lg"
            style={{ left: tipLeft, top: tipTop, width: 170, padding: "0.5rem 0.7rem", backdropFilter: "none", background: "var(--bg)" }}
            role="status"
          >
            <p className="muted">{fmtDate(a.date)}</p>
            <p className="flex items-center gap-2">
              <span aria-hidden className="inline-block w-3" style={{ borderTop: "2px solid var(--mint)" }} />
              <strong className="text-base text-fg">{fmtEuro(a.value)}</strong>
            </p>
            {a.delta !== null && <p className="muted">Änderung {signed(a.delta)}</p>}
          </div>
        )}
      </div>

      <details>
        <summary className="muted cursor-pointer text-sm">Als Tabelle anzeigen</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Datum</th>
                <th className="text-right">Änderung</th>
                <th className="text-right">Kassenstand</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p, i, all) => (
                <tr key={p.date}>
                  <td>{fmtDate(p.date)}{i === 0 ? " (heute)" : i === all.length - 1 ? " (Beginn)" : ""}</td>
                  <td className="text-right">{p.delta === null ? "–" : signed(p.delta)}</td>
                  <td className="text-right font-semibold">{fmtEuro(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
