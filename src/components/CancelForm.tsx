"use client";

import { useState } from "react";
import { Form } from "@/components/Form";
import { setEventStatus } from "@/app/actions/events";
import { CANCEL_REASONS } from "@/lib/eventtime";

/** Für Admin/Kassenwart: „Dieser Termin fällt leider aus“ mit Grund; Haken wieder entfernen = Termin findet statt. */
export function CancelForm({ eventId, cancelled, reason, holiday }: { eventId: string; cancelled: boolean; reason: string | null; holiday: string | null }) {
  const [on, setOn] = useState(cancelled);
  const kind = reason ? (CANCEL_REASONS.find((k) => reason === k || reason.startsWith(`${k}: `)) ?? "Sonstiges") : holiday ? "Feiertag" : "";
  const text = reason ? (reason === kind ? "" : reason.startsWith(`${kind}: `) ? reason.slice(kind.length + 2) : reason) : holiday && !cancelled ? holiday : "";
  return (
    <div id={`absagen-${eventId}`}>
      <Form action={setEventStatus} submit="Speichern" keepValues>
        <input type="hidden" name="id" value={eventId} />
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" name="cancelled" className="size-5" checked={on} onChange={(e) => setOn(e.target.checked)} /> Dieser Termin fällt leider aus
        </label>
        {on && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`rk-${eventId}`}>Grund</label>
              <select id={`rk-${eventId}`} name="reason_kind" className="input" defaultValue={kind} required>
                <option value="" disabled>Bitte wählen …</option>
                {CANCEL_REASONS.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`rt-${eventId}`}>Kurzer Text (bei „Sonstiges“ nötig)</label>
              <input id={`rt-${eventId}`} name="reason_text" maxLength={100} className="input" defaultValue={text} />
            </div>
          </div>
        )}
        <p className="muted text-sm">Wer zugesagt hat oder einkaufen wollte, bekommt eine kurze Mail. Entfernst du den Haken, findet der Termin wieder statt.</p>
      </Form>
    </div>
  );
}
