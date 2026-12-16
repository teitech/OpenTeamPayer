"use client";

import { useActionState } from "react";
import type { CodesState } from "@/app/actions/security";

/** Formular, dessen Aktion Wiederherstellungscodes zurückgeben kann; zeigt sie einmalig an. */
export function CodesForm({ action, submit, children }: { action: (s: CodesState, f: FormData) => Promise<CodesState>; submit: string; children: React.ReactNode }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  if (state?.codes) {
    const text = state.codes.join("\n");
    return (
      <div className="space-y-3">
        <p role="status" className="text-mint font-semibold">{state.ok}</p>
        <p className="font-semibold">Deine Wiederherstellungscodes:</p>
        <ul className="grid grid-cols-2 gap-2 font-mono text-lg">
          {state.codes.map((c) => <li key={c} className="rounded bg-black/20 px-2 py-1 text-center">{c}</li>)}
        </ul>
        <p className="muted text-sm">
          Bewahre sie sicher auf, z. B. ausgedruckt oder im Passwort-Manager. Jeder Code funktioniert genau einmal,
          falls du dein Handy nicht zur Hand hast. Sie werden nur jetzt angezeigt.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => navigator.clipboard.writeText(text)}>Kopieren</button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>Drucken</button>
          <a href="/" className="btn">Fertig</a>
        </div>
      </div>
    );
  }
  return (
    <form action={formAction} className="space-y-4">
      {children}
      {state?.error && <p role="alert" className="text-danger font-semibold">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Bitte warten …" : submit}</button>
    </form>
  );
}
