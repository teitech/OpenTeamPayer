import Link from "next/link";
import { holidayName } from "@/lib/holidays";
import { getSettings } from "@/lib/data";
import { requireStaff, requireFeature } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { todayBerlin } from "@/lib/schedule";
import { WEEKDAYS, fmtEventDate, fmtTime } from "@/lib/eventtime";
import { MAX_UPCOMING, loadUpcoming } from "@/lib/events";
import { Field, Form } from "@/components/Form";
import { createEvent, createSeries, deleteEvent, endSeries } from "@/app/actions/events";

function CommonFields() {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Titel" name="title" />
        <Field label="Uhrzeit" name="event_time" type="time" defaultValue="09:00" />
      </div>
      <Field label="Notiz (optional)" name="note" required={false} />
      <Field
        label="Anmeldeschluss in Stunden vor Beginn (optional)"
        name="deadline_hours"
        type="number"
        required={false}
        hint="Zum Beispiel 21 bei Beginn um 9 Uhr heißt: Änderungen sind bis 12 Uhr am Vortag möglich. Leer = bis zum Beginn."
      />
    </>
  );
}

export default async function Verwalten() {
  await requireFeature("events");
  await requireStaff();
  const admin = createAdminClient();
  const { holidayRegion } = await getSettings();
  const today = todayBerlin();
  const [events, { data: series }] = await Promise.all([loadUpcoming(admin, today), admin.from("event_series").select("*").eq("active", true).order("created_at")]);
  return (
    <div className="space-y-5">
      <Link href="/termine" className="text-accent underline">← Zurück zu den Terminen</Link>
      <h1 className="text-2xl font-bold">Termine verwalten</h1>

      <details open className="card">
        <summary className="cursor-pointer text-xl font-bold">So funktioniert es</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li><strong>Wiederkehrender Termin:</strong> zum Beispiel „jeden Freitag“. Die App hält automatisch immer die nächsten {MAX_UPCOMING} Termine bereit. Ist einer vorbei, kommt der nächste dazu.</li>
          <li><strong>Einzelner Termin:</strong> für eine einmalige Gelegenheit. Es sind bis zu {MAX_UPCOMING} künftige einzelne Termine möglich.</li>
          <li><strong>Termin fällt aus:</strong> Auf der Seite „Termine“ setzt du bei dem Termin den Haken „Dieser Termin fällt leider aus“ und wählst einen Grund. Alle sehen den Grund, wer zugesagt hat oder einkaufen wollte, bekommt eine Mail. Bei einem wiederkehrenden Termin entsteht er nicht neu. Auf Feiertage weist die App hin.</li>
          <li><strong>Erinnerung:</strong> Am Morgen vor dem Termin bekommt jedes Mitglied ohne Antwort eine Mail. Wer das nicht möchte, schaltet es unter „Mein Konto“ ab.</li>
          <li><strong>Datenschutz:</strong> Die Antworten und Kommentare werden einen Tag nach dem Termin gelöscht, es bleibt nur die Summe.</li>
          <li>Für ein anderes Mitglied eintragen kannst du auf der Seite „Termine“, auch nach dem Anmeldeschluss.</li>
        </ul>
      </details>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Wiederkehrende Termine</h2>
        {(series ?? []).map((s) => (
          <Form key={s.id} action={endSeries} submit="Beenden" className="space-y-2">
            <input type="hidden" name="id" value={s.id} />
            <p>
              <strong>{s.title}</strong> · jeden {WEEKDAYS[s.weekday]}, {fmtTime(s.event_time)} Uhr
              {s.deadline_hours !== null && <span className="muted"> · Anmeldeschluss {s.deadline_hours} Std. vorher</span>}
            </p>
          </Form>
        ))}
        {(series ?? []).length === 0 && <p className="muted">Noch keiner angelegt.</p>}
        <h3 className="font-bold pt-2">Neuen wiederkehrenden Termin anlegen</h3>
        <Form action={createSeries} submit="Anlegen">
          <div>
            <label className="label" htmlFor="weekday">Wochentag</label>
            <select id="weekday" name="weekday" className="input" defaultValue="5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <option key={d} value={d}>{WEEKDAYS[d]}</option>
              ))}
            </select>
          </div>
          <CommonFields />
        </Form>
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Kommende Termine</h2>
        {events.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
            <p>
              <strong>{e.title}</strong> · {fmtEventDate(e.event_date)}, {fmtTime(e.event_time)} Uhr
              {e.series_id && <span className="muted"> · wiederkehrend</span>}
              {e.cancelled && <span className="badge ml-2">fällt aus{e.cancel_reason ? `: ${e.cancel_reason}` : ""}</span>}
              {!e.cancelled && holidayName(e.event_date, holidayRegion) && <span className="text-danger font-semibold"> · 📅 Feiertag: {holidayName(e.event_date, holidayRegion)}</span>}
            </p>
            <div className="flex gap-2">
              <Link href={`/termine#absagen-${e.id}`} className="btn btn-ghost">{e.cancelled ? "Status ändern" : "Absagen"}</Link>
              {!e.series_id && (
                <Form action={deleteEvent} submit="Löschen" className="space-y-0">
                  <input type="hidden" name="id" value={e.id} />
                </Form>
              )}
            </div>
          </div>
        ))}
        {events.length === 0 && <p className="muted">Keine Termine.</p>}
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Einzelnen Termin anlegen</h2>
        <Form action={createEvent} submit="Anlegen">
          <Field label="Datum" name="event_date" type="date" />
          <CommonFields />
        </Form>
      </section>
    </div>
  );
}
