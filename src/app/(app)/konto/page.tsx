import { getSettings } from "@/lib/data";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/db";
import { loadEntries, loadNames, openBalance } from "@/lib/data";
import { fmtEuro } from "@/lib/format";
import { EntryTable } from "@/components/EntryTable";
import { Field, Form } from "@/components/Form";
import { changeEmail } from "@/app/actions/auth";
import { setReminderPref } from "@/app/actions/events";
import { endOtherSessions, endSession } from "@/app/actions/security";
import { listSessions } from "@/lib/session";
import { describeDevice } from "@/lib/device";

export default async function Konto() {
  const me = await requireUser();
  const { features } = await getSettings();
  const db = await createClient();
  const entries = await loadEntries(db, me.id);
  const names = await loadNames(entries);
  const open = openBalance(entries);
  const sessions = await listSessions(me.id);
  const fmt = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Mein Konto</h1>
      <section className="card space-y-3">
        <p className="muted font-semibold">Aktueller Stand</p>
        <p className={`text-3xl font-extrabold ${open > 0 ? "text-danger" : "text-mint"}`}>
          {open > 0 ? `${fmtEuro(open)} offen` : open < 0 ? `${fmtEuro(-open)} Guthaben` : "ausgeglichen"}
        </p>
      </section>
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">E-Mail ändern</h2>
        <Form action={changeEmail} submit="Bestätigungslink senden" keepValues clearOnOk>
          <Field label="Neue E-Mail-Adresse" name="email" type="email" defaultValue={me.email} autoComplete="email" />
          <Field label="Aktuelles Passwort" name="current" type="password" autoComplete="current-password" />
          <div className="muted text-sm space-y-1">
            <p className="font-semibold">So funktioniert die Änderung:</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Du bekommst eine E-Mail an die <strong>neue</strong> Adresse (1 Stunde gültig).</li>
              <li>Öffne den Link und klicke auf „Jetzt bestätigen“. Erst dann gilt die neue Adresse.</li>
              <li>An die <strong>alte</strong> Adresse geht zur Sicherheit ein Hinweis über die Änderung.</li>
              <li>Danach meldest du dich nur noch mit der neuen Adresse an. Dein Passwort bleibt gleich.</li>
            </ol>
          </div>
        </Form>
      </section>
      {features.events && (
        <section className="card space-y-3">
          <h2 className="text-xl font-bold">Erinnerung zu Terminen</h2>
          <Form action={setReminderPref} submit="Speichern" keepValues>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="event_reminders" className="size-5" defaultChecked={me.event_reminders !== false} /> Mich am Tag vor einem Termin per Mail erinnern, wenn ich noch nicht geantwortet habe
            </label>
          </Form>
        </section>
      )}
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Anmeldung und Sicherheit</h2>
        <div className="flex flex-wrap gap-2">
          <Link href="/passwort-aendern" className="btn btn-ghost">Passwort ändern</Link>
          <Link href="/zwei-faktor" className="btn btn-ghost">
            Zwei-Faktor-Anmeldung: {me.totp_enabled_at ? "an" : "aus"}
          </Link>
        </div>
        {!me.totp_enabled_at && (
          <p className="muted text-sm">Freiwillig, aber empfohlen: Mit einem Code vom Handy kommt niemand mit einem erratenen Passwort in dein Konto.</p>
        )}
        <h3 className="font-bold pt-2">Angemeldete Geräte</h3>
        <ul className="space-y-2">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-muted/20 pb-2">
              <span>
                <span className="font-semibold">{describeDevice(s.userAgent)}</span>
                {s.current && <span className="text-mint text-sm"> · dieses Gerät</span>}
                <br />
                <span className="muted text-sm">
                  angemeldet {fmt(s.createdAt)} · zuletzt aktiv {fmt(s.lastSeenAt)}{s.ip ? ` · ${s.ip}` : ""}
                </span>
              </span>
              {!s.current && (
                <form action={endSession}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="btn btn-ghost">Abmelden</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {sessions.length > 1 && (
          <form action={endOtherSessions}>
            <button className="btn btn-ghost">Alle anderen Geräte abmelden</button>
          </form>
        )}
      </section>
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Zahlungshistorie</h2>
        <p className="muted text-sm">Plus = noch zu zahlen, Minus = bezahlt bzw. gutgeschrieben.</p>
        <EntryTable entries={entries} names={names} />
      </section>
    </div>
  );
}
