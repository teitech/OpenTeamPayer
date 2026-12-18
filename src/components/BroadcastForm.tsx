"use client";

import { useState } from "react";
import { Form } from "@/components/Form";
import { sendBroadcast } from "@/app/actions/broadcast";
import { buildBroadcast, BROADCAST_BODY_MAX, BROADCAST_PLACEHOLDERS, BROADCAST_SUBJECT_MAX } from "@/lib/broadcast";

/** Rundmail schreiben, Vorschau mit dem eigenen Namen als Beispiel, Absenden erst nach Bestätigung. */
export function BroadcastForm({ count, sender, sampleGreeting }: { count: number; sender: string; sampleGreeting: string }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [first, ...rest] = sender.split(" ");
  const preview = buildBroadcast(subject, body, { greeting: sampleGreeting, firstName: first, lastName: rest.join(" ") }, sender);
  return (
    <Form action={sendBroadcast} submit={`An ${count} Mitglieder senden`} keepValues>
      <div>
        <label className="label" htmlFor="subject">Betreff</label>
        <input id="subject" name="subject" required maxLength={BROADCAST_SUBJECT_MAX} className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="body">Text</label>
        <textarea id="body" name="body" required rows={8} maxLength={BROADCAST_BODY_MAX} className="input" value={body} onChange={(e) => setBody(e.target.value)} />
        <p className="muted text-sm mt-1">
          Die Anrede und der Gruß mit deinem Namen kommen automatisch dazu. Platzhalter: {BROADCAST_PLACEHOLDERS.map((p) => `{${p.key}}`).join(", ")}.
        </p>
      </div>
      <div className="rounded-lg border border-[var(--card-border)] p-3 space-y-1">
        <p className="muted text-sm">Vorschau (so sieht {first} die Mail):</p>
        <p className="font-semibold">{preview.subject || "(Betreff)"}</p>
        {preview.lines.map((l, i) => (l === "" ? <br key={i} /> : <p key={i}>{l}</p>))}
      </div>
      <label className="flex gap-3 items-start">
        <input type="checkbox" name="confirm" required className="size-5 mt-0.5" />
        <span>Ja, die Mail soll jetzt an {count} Mitglieder gesendet werden. Das lässt sich nicht zurücknehmen.</span>
      </label>
    </Form>
  );
}
