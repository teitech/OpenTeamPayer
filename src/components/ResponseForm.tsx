"use client";

import { useState } from "react";
import { Form } from "@/components/Form";
import { saveResponse } from "@/app/actions/events";
import type { PortionSettings } from "@/lib/settings";

type Mine = { status: "ja" | "nein"; portions: number; comment: string | null } | undefined;

/** Anmeldung/Abmeldung zu einem Termin. Mit `members` (nur Verwaltung) kann man für andere eintragen. */
export function ResponseForm({ eventId, mine, members, portions }: { eventId: string; mine?: Mine; members?: { id: string; name: string }[]; portions: PortionSettings }) {
  const [status, setStatus] = useState<string>(mine?.status ?? "");
  return (
    <Form action={saveResponse} submit={mine && !members ? "Antwort ändern" : "Antwort speichern"} keepValues>
      <input type="hidden" name="event_id" value={eventId} />
      {members && (
        <div>
          <label className="label" htmlFor={`m-${eventId}`}>Für Mitglied</label>
          <select id={`m-${eventId}`} name="member_id" className="input" required defaultValue="">
            <option value="" disabled>Bitte wählen …</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      )}
      <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Teilnahme">
        <label className="flex items-center gap-2">
          <input type="radio" name="status" value="ja" className="size-5" checked={status === "ja"} onChange={() => setStatus("ja")} required /> Ich komme
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="status" value="nein" className="size-5" checked={status === "nein"} onChange={() => setStatus("nein")} /> Ich komme nicht
        </label>
      </div>
      {status === "ja" && portions.enabled && (
        <div>
          <label className="label" htmlFor={`p-${eventId}`}>Anzahl {portions.plural}</label>
          <select id={`p-${eventId}`} name="portions" className="input" defaultValue={String(mine?.status === "ja" ? Math.min(mine.portions, portions.max) : portions.defaultCount)}>
            {Array.from({ length: portions.max }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor={`c-${eventId}`}>Kommentar (optional)</label>
        <input id={`c-${eventId}`} name="comment" maxLength={140} defaultValue={mine?.comment ?? ""} className="input" placeholder={portions.enabled ? `z. B. nur 1 ${portions.singular}, ich mache Diät` : "z. B. ich komme etwas später"} />
      </div>
    </Form>
  );
}
