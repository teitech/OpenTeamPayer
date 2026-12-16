import { requireStaff, requireFeature } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { Field, Form } from "@/components/Form";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { fmtDateTime } from "@/lib/format";
import { todayBerlin } from "@/lib/schedule";
import { deleteAnnouncement, saveAnnouncement } from "@/app/actions/announcement";

export default async function Bekanntmachung() {
  await requireFeature("messages");
  await requireStaff();
  const admin = createAdminClient();
  const { data: a } = await admin.from("announcement").select("*").maybeSingle();
  let by = "";
  if (a?.updated_by) {
    const { data: p } = await admin.from("profiles").select("first_name, last_name").eq("id", a.updated_by).maybeSingle();
    if (p) by = `${p.first_name} ${p.last_name}`;
  }
  const expired = !!a?.expires_on && a.expires_on < todayBerlin();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Bekanntmachung</h1>
      <section className="card space-y-2">
        <p>
          Hier schreibst du einen Hinweis, den alle Mitglieder oben auf ihrer Übersicht sehen, zum Beispiel eine Ankündigung. Es gibt immer nur eine Bekanntmachung: Ein
          neuer Text ersetzt den alten. Der Hinweis bleibt sichtbar, bis das Ablaufdatum erreicht ist oder du ihn entfernst. Es wird keine Mail verschickt.
        </p>
      </section>

      {a && (
        <section className="space-y-2">
          <h2 className="text-xl font-bold">So sehen die Mitglieder es</h2>
          {expired && <p className="text-danger font-semibold">Dieser Hinweis ist abgelaufen und wird den Mitgliedern nicht mehr angezeigt.</p>}
          <AnnouncementBanner title={a.title} body={a.body} expiresOn={a.expires_on} />
          <p className="muted text-sm">Zuletzt geändert {fmtDateTime(a.updated_at)}{by ? ` von ${by}` : ""}.</p>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">{a ? "Bekanntmachung ändern" : "Neue Bekanntmachung"}</h2>
        <Form action={saveAnnouncement} submit="Veröffentlichen" keepValues>
          <Field label="Überschrift (optional)" name="title" required={false} defaultValue={a?.title ?? ""} />
          <div>
            <label className="label" htmlFor="body">Text</label>
            <textarea id="body" name="body" required rows={5} maxLength={2000} defaultValue={a?.body ?? ""} className="input" />
          </div>
          <Field label="Sichtbar bis (optional, leer = bis du den Hinweis entfernst)" name="expires_on" type="date" required={false} defaultValue={a?.expires_on ?? ""} />
        </Form>
        {a && (
          <Form action={deleteAnnouncement} submit="Bekanntmachung entfernen" className="space-y-2">
            <p className="muted text-sm">Entfernt den Hinweis sofort bei allen Mitgliedern.</p>
          </Form>
        )}
      </section>
    </div>
  );
}
