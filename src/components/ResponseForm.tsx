"use client";

import { useState } from "react";
import { Form } from "@/components/Form";
import { saveResponse } from "@/app/actions/events";

type Mine = { status: "ja" | "nein"; portions: number; comment: string | null } | undefined;

/** Anmeldung/Abmeldung zu einem Termin. Mit `members` (nur Verwaltung) kann man für andere eintragen. */
export function ResponseForm({ eventId, mine, members }: { eventId: string; mine?: Mine; members?: { id: string; name: string }[] }) {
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
      {status === "ja" && (
        <div>
          <label className="label" htmlFor={`p-${eventId}`}>Anzahl Brötchen</label>
          <select id={`p-${eventId}`} name="portions" className="input" defaultValue={String(mine?.status === "ja" ? mine.portions : 2)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor={`c-${eventId}`}>Kommentar (optional)</label>
        <input id={`c-${eventId}`} name="comment" maxLength={140} defaultValue={mine?.comment ?? ""} className="input" placeholder="z. B. nur 1 Brötchen, ich mache Diät" />
      </div>
    </Form>
  );
}
