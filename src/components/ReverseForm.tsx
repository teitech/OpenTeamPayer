"use client";

import { Form } from "./Form";
import { reverseEntry } from "@/app/actions/ledger";

export function ReverseForm({ id }: { id: string }) {
  return (
    <details>
      <summary className="cursor-pointer text-danger font-semibold">Stornieren</summary>
      <Form action={reverseEntry} submit="Storno buchen" className="space-y-2 mt-2">
        <input type="hidden" name="id" value={id} />
        <label className="label" htmlFor={`note-${id}`}>
          Begründung (Pflicht)
        </label>
        <input id={`note-${id}`} name="note" required className="input" />
      </Form>
    </details>
  );
}
