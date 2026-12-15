import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLACEHOLDERS } from "@/lib/mailtemplate";
import { Field, Form } from "@/components/Form";
import { deleteTemplate, saveTemplate } from "@/app/actions/mailtemplates";

function BodyField({ defaultValue }: { defaultValue?: string }) {
  return (
    <div>
      <label className="label" htmlFor="body">Text</label>
      <textarea id="body" name="body" required rows={8} maxLength={5000} defaultValue={defaultValue} className="input" />
    </div>
  );
}

export default async function Vorlagen() {
  await requireStaff();
  const { data } = await createAdminClient().from("mail_templates").select("*").order("name");
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Mail-Vorlagen</h1>

      <details open className="card">
        <summary className="cursor-pointer text-xl font-bold">So funktionieren Vorlagen</summary>
        <div className="mt-3 space-y-3">
          <p>
            Hier legst du Texte an, die du bei einem Mitglied mit einem Klick als Mail senden kannst, zum Beispiel eine Zahlungserinnerung. Auf der Seite des
            Mitglieds wählst du die Vorlage aus, siehst eine Vorschau und schickst sie ab. Die Mail geht nur an dieses eine Mitglied.
          </p>
          <p>Platzhalter in geschweiften Klammern werden beim Senden durch die echten Werte ersetzt:</p>
          <ul className="list-disc space-y-1 pl-5">
            {PLACEHOLDERS.map((p) => (
              <li key={p.key}>
                <code>{`{${p.key}}`}</code>: {p.text}
              </li>
            ))}
          </ul>
          <p className="muted text-sm">
            Die Mail wird als reiner Text verschickt. Jeder Versand wird auf der Seite des Mitglieds protokolliert. Eine Änderung an einer Vorlage wirkt nur auf
            künftige Mails.
          </p>
        </div>
      </details>

      {(data ?? []).map((t) => (
        <section key={t.id} className="card space-y-3">
          <Form action={saveTemplate} submit="Speichern" keepValues>
            <input type="hidden" name="id" value={t.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" name="name" defaultValue={t.name} />
              <Field label="Betreff" name="subject" defaultValue={t.subject} />
            </div>
            <BodyField defaultValue={t.body} />
          </Form>
          <Form action={deleteTemplate} submit="Löschen" className="space-y-2">
            <input type="hidden" name="id" value={t.id} />
          </Form>
        </section>
      ))}

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Neue Vorlage</h2>
        <Form action={saveTemplate} submit="Anlegen">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" name="name" />
            <Field label="Betreff" name="subject" />
          </div>
          <BodyField />
        </Form>
      </section>
    </div>
  );
}
