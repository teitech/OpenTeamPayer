"use client";

import { useState } from "react";
import { Form } from "@/components/Form";
import { renderTemplate, type TemplateVars } from "@/lib/mailtemplate";
import { sendTemplateMail } from "@/app/actions/mailtemplates";

type Tpl = { id: string; name: string; subject: string; body: string };

/** Vorlage wählen, Vorschau mit den echten Werten des Mitglieds ansehen, senden. */
export function SendMailForm({ memberId, templates, vars, sentToday }: { memberId: string; templates: Tpl[]; vars: TemplateVars; sentToday: string[] }) {
  const [id, setId] = useState(templates[0].id);
  const t = templates.find((x) => x.id === id) ?? templates[0];
  return (
    <Form action={sendTemplateMail} submit="Mail senden" keepValues>
      <input type="hidden" name="member_id" value={memberId} />
      <div>
        <label className="label" htmlFor="template_id">Vorlage</label>
        <select id="template_id" name="template_id" className="input" value={id} onChange={(e) => setId(e.target.value)}>
          {templates.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </select>
      </div>
      <div className="rounded-lg border border-[var(--card-border)] p-3 space-y-2" aria-label="Vorschau">
        <p className="muted text-sm">Vorschau</p>
        <p className="font-semibold">{renderTemplate(t.subject, vars)}</p>
        <p className="whitespace-pre-wrap">{renderTemplate(t.body, vars)}</p>
      </div>
      {sentToday.includes(t.name) && (
        <label className="flex items-center gap-2">
          <input type="checkbox" name="again" className="size-5" /> Trotzdem noch einmal senden (heute schon gesendet)
        </label>
      )}
    </Form>
  );
}
