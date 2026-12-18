import { requireUser, requireFeature } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { Form } from "@/components/Form";
import { fmtDateTime } from "@/lib/format";
import { CONTACT_LIMIT_PER_HOUR, CONTACT_MAX_LENGTH, CONTACT_TOPICS } from "@/lib/contact";
import { sendContact } from "@/app/actions/contact";

export default async function Nachricht() {
  await requireFeature("messages");
  const me = await requireUser();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data } = await createAdminClient().from("contact_log").select("created_at").eq("sender_id", me.id).gte("created_at", since).order("created_at");
  const used = data?.length ?? 0;
  const left = Math.max(0, CONTACT_LIMIT_PER_HOUR - used);
  const freeAt = used >= CONTACT_LIMIT_PER_HOUR ? new Date(new Date(data![used - CONTACT_LIMIT_PER_HOUR].created_at).getTime() + 3600_000).toISOString() : null;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Nachricht senden</h1>
      <section className="card space-y-3">
        <p>
          Schreibe hier an die Admins und/oder die Kassenwarte, zum Beispiel bei einer Frage, einem Fehler oder einer Idee. Die Nachricht geht per Mail an die hinterlegten Adressen.
          Antworten kommen direkt an deine Mailadresse ({me.email}).
        </p>
        <p className={left === 0 ? "text-danger font-semibold" : "text-mint font-semibold"}>
          {left === 0
            ? `Du hast dein Limit erreicht. Die nächste Nachricht ist ab ${fmtDateTime(freeAt)} möglich.`
            : `Du kannst in dieser Stunde noch ${left} von ${CONTACT_LIMIT_PER_HOUR} Nachrichten senden.`}
        </p>
        {left > 0 && (
          <Form action={sendContact} submit="Nachricht senden" keepValues clearOnOk>
            <fieldset className="space-y-2">
              <legend className="label">Empfänger (mindestens einer)</legend>
              <label className="flex items-center gap-2"><input type="checkbox" name="to_admin" className="size-5" /> Admin</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="to_kassenwart" className="size-5" /> Kassenwart</label>
            </fieldset>
            <div>
              <label className="label" htmlFor="topic">Betreff</label>
              <select id="topic" name="topic" className="input" required defaultValue="">
                <option value="" disabled>Bitte wählen …</option>
                {CONTACT_TOPICS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="message">Nachricht</label>
              <textarea id="message" name="message" required rows={6} maxLength={CONTACT_MAX_LENGTH} className="input" />
              <p className="muted text-sm mt-1">Höchstens {CONTACT_MAX_LENGTH} Zeichen. Bei „Fehler in OpenTeamPayer“ hängt die App automatisch Version und Browser an.</p>
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" name="copy" className="size-5" /> Kopie an mich senden</label>
          </Form>
        )}
      </section>
    </div>
  );
}
