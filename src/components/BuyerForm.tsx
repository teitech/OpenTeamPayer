"use client";

import { Form } from "@/components/Form";
import { setBuyer } from "@/app/actions/events";

/** „Ich kaufe ein“ / „Nicht mehr einkaufen“ für einen Termin. */
export function BuyerForm({ eventId, isBuyer, comment }: { eventId: string; isBuyer: boolean; comment: string | null }) {
  if (isBuyer) {
    return (
      <Form key="leave" action={setBuyer} submit="Nicht mehr einkaufen" className="space-y-2" keepValues>
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="intent" value="leave" />
        <p className="text-mint font-semibold">Du kaufst ein.{comment ? ` „${comment}“` : ""}</p>
      </Form>
    );
  }
  return (
    <Form key="join" action={setBuyer} submit="Ich kaufe ein" keepValues clearOnOk>
      <input type="hidden" name="event_id" value={eventId} />
      <div>
        <label className="label" htmlFor={`b-${eventId}`}>Kommentar (optional)</label>
        <input id={`b-${eventId}`} name="comment" maxLength={140} className="input" placeholder="z. B. ich hole die Brötchen" />
      </div>
    </Form>
  );
}
