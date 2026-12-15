import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/db";
import { loadEntries, loadNames, openBalance } from "@/lib/data";
import { fmtEuro } from "@/lib/format";
import { EntryTable } from "@/components/EntryTable";
import { Field, Form } from "@/components/Form";
import { changeEmail } from "@/app/actions/auth";
import { setReminderPref } from "@/app/actions/events";

export default async function Konto() {
  const me = await requireUser();
  const db = await createClient();
  const entries = await loadEntries(db, me.id);
  const names = await loadNames(entries);
  const open = openBalance(entries);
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
        <Form action={changeEmail} submit="Bestätigungslink senden">
          <Field label="Neue E-Mail-Adresse" name="email" type="email" defaultValue={me.email} autoComplete="email" />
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
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Erinnerung zu Terminen</h2>
        <Form action={setReminderPref} submit="Speichern" keepValues>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="event_reminders" className="size-5" defaultChecked={me.event_reminders !== false} /> Mich am Tag vor einem Termin per Mail erinnern, wenn ich noch nicht geantwortet habe
          </label>
        </Form>
      </section>
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Passwort</h2>
        <Link href="/passwort-aendern" className="btn btn-ghost">Passwort ändern</Link>
      </section>
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Zahlungshistorie</h2>
        <p className="muted text-sm">Plus = noch zu zahlen, Minus = bezahlt bzw. gutgeschrieben.</p>
        <EntryTable entries={entries} names={names} />
      </section>
    </div>
  );
}
