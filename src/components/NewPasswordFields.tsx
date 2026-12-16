"use client";

import { useEffect, useState } from "react";
import type { PersonalInfo, Strength } from "@/lib/passwordpolicy";

const LABELS = ["sehr schwach", "schwach", "mittel", "gut", "sehr gut"];
const COLORS = ["bg-danger", "bg-danger", "bg-amber-500", "bg-mint", "bg-mint"];

/** Neues Passwort + Wiederholung mit Stärkeanzeige (die gleichen Regeln prüft der Server). */
export function NewPasswordFields({ info = {} }: { info?: PersonalInfo }) {
  const [pw, setPw] = useState("");
  const [result, setResult] = useState<Strength | null>(null);
  useEffect(() => {
    if (!pw) return setResult(null);
    let cancel = false;
    // Wörterlisten erst bei Bedarf laden
    const t = setTimeout(() => {
      import("@/lib/passwordpolicy").then(({ checkPassword }) => {
        if (!cancel) setResult(checkPassword(pw, info));
      });
    }, 150);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [pw, info]);
  const score = result?.score ?? 0;
  return (
    <>
      <div>
        <label className="label" htmlFor="password">Neues Passwort</label>
        <input id="password" name="password" type="password" required autoComplete="new-password" className="input"
          value={pw} onChange={(e) => setPw(e.target.value)} aria-describedby="pw-hint pw-strength" />
        <p id="pw-hint" className="muted text-sm mt-1">
          Mindestens 12 Zeichen. Am besten ein kurzer Satz, z. B. aus vier Wörtern. Sonderzeichen sind nicht nötig.
        </p>
        {pw && (
          <div id="pw-strength" className="mt-2 space-y-1" aria-live="polite">
            <div className="flex gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`h-1.5 flex-1 rounded ${result && score > i ? COLORS[score] : "bg-muted/30"}`} />
              ))}
            </div>
            <p className={`text-sm ${result?.ok ? "text-mint" : "text-danger"}`}>
              {!result ? "Wird geprüft …" : result.ok ? `Stärke: ${LABELS[score]}` : result.message}
            </p>
          </div>
        )}
      </div>
      <div>
        <label className="label" htmlFor="password2">Wiederholen</label>
        <input id="password2" name="password2" type="password" required autoComplete="new-password" className="input" />
      </div>
    </>
  );
}
