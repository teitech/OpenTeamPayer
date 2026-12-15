"use client";

import { useState } from "react";
import type { GuideSection } from "@/lib/guide";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** Anleitung mit Stichwortsuche: filtert Einträge nach Titel, Text und Stichwörtern (alle Suchwörter müssen vorkommen). */
export function GuideView({ sections }: { sections: GuideSection[] }) {
  const [q, setQ] = useState("");
  const words = norm(q).split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const filtered = sections
    .map((s) => ({
      ...s,
      items: s.items.filter((i) => {
        const hay = norm(`${s.title} ${i.title} ${i.text.join(" ")} ${i.keywords ?? ""}`);
        return words.every((w) => hay.includes(w));
      }),
    }))
    .filter((s) => s.items.length > 0);
  const hits = filtered.reduce((n, s) => n + s.items.length, 0);

  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <label className="block space-y-1">
          <span className="font-semibold">Stichwortsuche</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="z. B. Rechnung, Anmeldeschluss, Passwort"
            className="input w-full"
            autoComplete="off"
          />
        </label>
        {searching ? (
          <p className="muted text-sm" role="status">
            {hits === 0 ? "Nichts gefunden. Versuche ein anderes Wort oder schreibe uns über „Nachricht“." : `${hits} ${hits === 1 ? "Treffer" : "Treffer"}`}
          </p>
        ) : (
          <nav aria-label="Inhalt" className="flex flex-wrap gap-2">
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="btn btn-ghost">
                <span aria-hidden>{s.icon}</span> {s.title}
              </a>
            ))}
          </nav>
        )}
      </section>

      {filtered.map((s) => (
        <section key={s.id} id={s.id} className="card space-y-2 scroll-mt-4">
          <h2 className="text-xl font-bold">
            <span aria-hidden>{s.icon}</span> {s.title}
          </h2>
          {s.items.map((i) => (
            <details key={i.title} open={searching} className="group border-t border-[var(--card-border)] pt-2">
              <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="inline-block w-5 text-accent group-open:rotate-90 transition-transform">▸</span>
                {i.title}
              </summary>
              <div className="mt-2 space-y-2 pl-5">
                {i.text.map((t, n) => (
                  <p key={n}>{t}</p>
                ))}
              </div>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
