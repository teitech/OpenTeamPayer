"use client";

import { useState } from "react";
import { Field, Form } from "./Form";
import { SCHEDULE_LABELS, priceFor, type ModelPrices, type Schedule } from "@/lib/schedule";

type Model = { id: string; name: string } & ModelPrices;
const PER: Partial<Record<Schedule, string>> = {
  monatlich: "pro Monat",
  vierteljaehrlich: "pro Vierteljahr",
  halbjaehrlich: "pro Halbjahr",
  jaehrlich: "pro Jahr",
};
const euro = (n: number) => n.toFixed(2).replace(".", ",");
type Initial = {
  id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  gender?: string;
  role?: string;
  payment_model_id?: string;
  schedule?: Schedule;
  next_due_date?: string | null;
};

export function MemberForm({
  action,
  models,
  initial = {},
  isAdmin,
  accountEditable = true,
  submit,
}: {
  action: (s: undefined | { error?: string; ok?: string }, f: FormData) => Promise<undefined | { error?: string; ok?: string }>;
  models: Model[];
  initial?: Initial;
  isAdmin: boolean;
  accountEditable?: boolean;
  submit: string;
}) {
  const [schedule, setSchedule] = useState<Schedule>(initial.schedule ?? "pausiert");
  const recurring = ["monatlich", "vierteljaehrlich", "halbjaehrlich", "jaehrlich"].includes(schedule);

  return (
    <Form action={action} submit={submit} keepValues>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {accountEditable ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vorname" name="first_name" defaultValue={initial.first_name} autoComplete="off" />
          <Field label="Nachname" name="last_name" defaultValue={initial.last_name} autoComplete="off" />
          <Field label="E-Mail" name="email" type="email" defaultValue={initial.email} autoComplete="off" />
          <div>
            <label className="label" htmlFor="gender">Geschlecht (m/w/d)</label>
            <select id="gender" name="gender" className="input" defaultValue={initial.gender ?? ""} required>
              <option value="" disabled>Bitte wählen …</option>
              <option value="m">männlich (m)</option>
              <option value="w">weiblich (w)</option>
              <option value="d">divers (d)</option>
            </select>
          </div>
        </div>
      ) : (
        <p className="muted">Name, E-Mail und Geschlecht dieses Kontos kann nur ein Admin ändern.</p>
      )}

      {isAdmin && (
        <div>
          <label className="label" htmlFor="role">Benutzerrolle</label>
          <select id="role" name="role" className="input" defaultValue={initial.role ?? "mitglied"}>
            <option value="mitglied">Teammitglied</option>
            <option value="kassenwart">Kassenwart</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      )}

      <div>
        <label className="label" htmlFor="schedule">Zahlungsfälligkeit</label>
        <select id="schedule" name="schedule" className="input" value={schedule} onChange={(e) => setSchedule(e.target.value as Schedule)}>
          {(Object.keys(SCHEDULE_LABELS) as Schedule[]).map((s) => (
            <option key={s} value={s}>{SCHEDULE_LABELS[s]}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="payment_model_id">Zahlungsmodell</label>
        <select id="payment_model_id" name="payment_model_id" className="input" required defaultValue={initial.payment_model_id ?? ""}>
          <option value="" disabled>Bitte wählen …</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({recurring ? `${euro(priceFor(m, schedule))} € ${PER[schedule]}` : `${euro(Number(m.monthly_amount))} € pro Monat`})
            </option>
          ))}
        </select>
      </div>

      {recurring && (
        <Field
          label="Erstes (bzw. nächstes) Fälligkeitsdatum"
          name="start_date"
          type="date"
          defaultValue={initial.next_due_date ?? ""}
          hint="Danach wird automatisch im gewählten Intervall fällig (Betrag = Monatsbeitrag × Monate)."
        />
      )}
      {schedule === "pausiert" && <p className="muted">Pausiert: keine Forderungen und keine Erinnerungen.</p>}
    </Form>
  );
}
