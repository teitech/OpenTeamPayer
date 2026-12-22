import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { getSettings, loadEntries, loadNames, openBalance } from "@/lib/data";
import { EntryTable } from "@/components/EntryTable";
import { Field, Form } from "@/components/Form";
import { MemberForm } from "@/components/MemberForm";
import { fmtEuro } from "@/lib/format";
import { SCHEDULE_LABELS, addDays, isRecurring, todayBerlin, type Schedule } from "@/lib/schedule";
import { ROLE_LABELS, formatEuro, greeting, type Gender } from "@/lib/mail";
import { SendMailForm } from "@/components/SendMailForm";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { anonymizeMember, deactivateMember, resetMemberPassword, updateMember } from "@/app/actions/members";
import { resetTwoFactorFor } from "@/app/actions/security";
import { bookCharge, bookCredit, bookPayout, confirmPayment } from "@/app/actions/ledger";

export default async function MemberPage({ params }: PageProps<"/mitglieder/[id]">) {
  const { id } = await params;
  const me = await requireStaff();
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: models }, entries] = await Promise.all([
    admin.from("payment_models").select("*").order("monthly_amount", { ascending: false }),
    loadEntries(admin, id),
  ]);
  const names = await loadNames(entries);
  const { data: templates } = await admin.from("mail_templates").select("id, name, subject, body").order("name");
  const { data: mailLog } = await admin.from("mail_log").select("id, template_name, sent_on, sent_by").eq("member_id", id).order("created_at", { ascending: false }).limit(10);
  const senders = await loadNames((mailLog ?? []).map((l) => ({ confirmed_by: l.sent_by })) as never);
  const open = openBalance(entries);
  const isSelf = me.id === id;
  const canAccount = me.role === "admin" || p.role === "mitglied" || isSelf;
  const { data: acc } = await admin.from("app_users").select("totp_enabled_at").eq("id", id).maybeSingle();
  const twoFactorOn = Boolean(acc?.totp_enabled_at);
  const today = todayBerlin();
  const { features } = await getSettings();
  const amountPrefill = open > 0 ? open.toFixed(2) : "";

  const bookingFields = (noteRequired: boolean, amount = "") => (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Betrag in €" name="amount" type="number" defaultValue={amount} />
      <Field label="Datum" name="date" type="date" defaultValue={today} />
      <Field label="Bemerkung" name="note" required={noteRequired} />
    </div>
  );

  return (
    <div className="space-y-5">
      <Link href="/mitglieder" className="text-accent underline">← Alle Mitglieder</Link>
      <section className="card">
        <h1 className="text-2xl font-bold">{p.first_name} {p.last_name} {!p.active && <span className="badge">deaktiviert</span>}</h1>
        <p className="muted">{p.email} · {ROLE_LABELS[p.role as "admin"][p.gender as "m"]}</p>
        <p className={`text-3xl font-extrabold mt-2 ${open > 0 ? "text-danger" : "text-mint"}`}>
          {open > 0 ? `${fmtEuro(open)} offen` : open < 0 ? `${fmtEuro(-open)} Guthaben` : "ausgeglichen"}
        </p>
        <p className="mt-2">
          <span className="muted">Zahlungsfälligkeit: </span>
          <span className="font-semibold">{SCHEDULE_LABELS[p.schedule as Schedule] ?? p.schedule}</span>
          {isRecurring(p.schedule as Schedule) && p.next_due_date && (
            <>
              <span className="muted"> · nächste Fälligkeit: </span>
              <span className="font-semibold">{fmtDate(p.next_due_date)}</span>
            </>
          )}
        </p>
      </section>

      {p.active && (
        <>
          <section className="card space-y-3">
            <h2 className="text-xl font-bold">Zahlungseingang bestätigen</h2>
            <p className="muted text-sm">
              Für bar erhaltenes Geld: Das Konto des Mitglieds sinkt, und der Kassenstand steigt um den gezahlten Betrag.
            </p>
            {isSelf ? (
              <p className="muted">Eigene Zahlungen bestätigt eine andere Person (Vier-Augen-Prinzip).</p>
            ) : (
              <Form action={confirmPayment} submit="Zahlung bestätigen" celebrate>
                <input type="hidden" name="member_id" value={id} />
                {bookingFields(false, amountPrefill)}
              </Form>
            )}
          </section>
          {features.payout && (
            <section className="card space-y-3">
              <h2 className="text-xl font-bold">Auszahlung / Vorschuss</h2>
              <p className="muted text-sm">
                Zahlt Geld bar aus: Das Konto des Mitglieds wird belastet und die Kasse zugleich um denselben Betrag verringert.
                Normale Auszahlung geht nur für vorhandenes Guthaben (auch aus Rechnungen). Wer eine Rechnung vorgestreckt hat und das Geld sofort zurückbekommt: bei „Rechnung gutschreiben“ „sofort bar erstatten“ ankreuzen.
                Ein Vorschuss (Leihe) darf das Guthaben übersteigen, ist auf 100 € begrenzt und braucht ein Rückzahlungsdatum.
                Die Bemerkung ist für alle Mitglieder in der Ausgabenliste sichtbar, bitte ohne Namen schreiben.
              </p>
              {isSelf ? (
                <p className="muted">Eine Auszahlung an dich selbst bucht eine andere Person (Vier-Augen-Prinzip).</p>
              ) : (
                <Form action={bookPayout} submit="Auszahlen">
                  <input type="hidden" name="member_id" value={id} />
                  {bookingFields(true, open < 0 ? (-open).toFixed(2) : "")}
                  <p className="muted text-sm">
                    {open < 0 ? `Auszahlung höchstens ${fmtEuro(-open)} (vorhandenes Guthaben).` : "Kein Guthaben vorhanden: Nur als Vorschuss möglich."}
                  </p>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="advance" className="size-5" /> Als Vorschuss / Leihe (darf das Guthaben übersteigen, bis 100 €)
                  </label>
                  <Field label="Rückzahlung bis (nur bei Vorschuss)" name="due" type="date" required={false} defaultValue={addDays(today, 14)} />
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="notify" defaultChecked className="size-5" /> Quittungs-Mail an {p.first_name} senden
                  </label>
                </Form>
              )}
            </section>
          )}
          <section className="grid gap-5 md:grid-cols-2">
            <div className="card space-y-3">
              <h2 className="text-xl font-bold">Rechnung gutschreiben</h2>
              <p className="muted text-sm">
                Für eine Rechnung, die das Mitglied aus eigener Tasche bezahlt hat: Sein Konto sinkt, der Kassenstand bleibt unverändert (es ist kein Bargeld aus der Kasse geflossen). Die Rechnung erscheint in der Ausgabenliste. Bargeld verlässt die Kasse erst bei „sofort bar erstatten“{features.payout ? " oder einer späteren Auszahlung" : ""}.
              </p>
              {isSelf ? (
                <p className="muted">Eine Gutschrift für dich selbst bucht eine andere Person (Vier-Augen-Prinzip).</p>
              ) : (
                <Form action={bookCredit} submit="Gutschreiben">
                  <input type="hidden" name="member_id" value={id} />
                  {bookingFields(true)}
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="refund" className="size-5" /> Betrag sofort bar erstatten (Konto bleibt unverändert)
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="notify" defaultChecked className="size-5" /> Quittungs-Mail senden (nur bei Erstattung)
                  </label>
                </Form>
              )}
            </div>
            <div className="card space-y-3">
              <h2 className="text-xl font-bold">Belasten</h2>
              <p className="muted text-sm">
                Erhöht nur den offenen Betrag des Mitglieds. Der Kassenstand ändert sich erst, wenn die Zahlung bestätigt wird.
              </p>
              <Form action={bookCharge} submit="Belasten">
                <input type="hidden" name="member_id" value={id} />
                {bookingFields(true)}
              </Form>
            </div>
          </section>
        </>
      )}

      {p.active && canAccount && (templates ?? []).length > 0 && (
        <details className="card group">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-xl font-bold">
              <span aria-hidden className="inline-block w-5 text-accent group-open:rotate-90 transition-transform">▸</span>
              Mail an {p.first_name} senden
            </h2>
          </summary>
          <div className="mt-3 space-y-3">
          <p className="muted text-sm">Wähle eine Vorlage, prüfe die Vorschau und sende sie an {p.email}. Eigene Vorlagen legst du unter „Mail-Vorlagen“ an.</p>
          <SendMailForm
            memberId={id}
            templates={templates ?? []}
            vars={{
              Anrede: greeting(p.gender as Gender, p.first_name),
              Vorname: p.first_name,
              Nachname: p.last_name,
              "Offener Betrag": formatEuro(Math.max(open, 0)),
              Absender: `${me.first_name} ${me.last_name}`,
            }}
            sentToday={(mailLog ?? []).filter((l) => l.sent_on === today).map((l) => l.template_name)}
          />
          {(mailLog ?? []).length > 0 && (
            <div className="space-y-1">
              <h3 className="font-bold">Zuletzt gesendet</h3>
              <ul className="list-disc pl-5 text-sm">
                {(mailLog ?? []).map((l) => (
                  <li key={l.id}>
                    {fmtDate(l.sent_on)}: {l.template_name}{l.sent_by && senders[l.sent_by] ? `, gesendet von ${senders[l.sent_by]}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          </div>
        </details>
      )}

      {p.active && (
        <details className="card group">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-xl font-bold">
              <span aria-hidden className="inline-block w-5 text-accent group-open:rotate-90 transition-transform">▸</span>
              Stammdaten &amp; Zahlungsmodell
            </h2>
          </summary>
          <div className="mt-3 space-y-3">
          <MemberForm
            action={updateMember}
            models={(models ?? []).map((m) => ({ ...m, monthly_amount: Number(m.monthly_amount) }))}
            initial={{ ...p, id }}
            isAdmin={me.role === "admin"}
            accountEditable={canAccount}
            submit="Speichern"
          />
          </div>
        </details>
      )}

      {p.active && canAccount && !isSelf && (
        <section className="card space-y-4">
          <h2 className="text-xl font-bold">Zugang</h2>
          {p.must_change_password && p.temp_password_expires_at && (
            <p className="text-sm">
              ⏳ Ein vorläufiges Passwort wurde am {fmtDateTime(new Date(new Date(p.temp_password_expires_at).getTime() - 7 * 86400_000).toISOString())} verschickt. {p.first_name} hat noch kein eigenes Passwort festgelegt.
            </p>
          )}
          <Form action={resetMemberPassword} submit="Passwort zurücksetzen (neues vorläufiges Passwort per Mail)" keepValues buttonClass="btn btn-ghost">
            <input type="hidden" name="id" value={id} />
          </Form>
          <p className="text-sm">Zwei-Faktor-Anmeldung: <strong>{twoFactorOn ? "eingeschaltet" : "aus"}</strong></p>
          {twoFactorOn && me.role === "admin" && (
            <Form action={resetTwoFactorFor} submit="Zwei-Faktor-Anmeldung zurücksetzen (z. B. Handy verloren)" keepValues buttonClass="btn btn-ghost" className="space-y-2">
              <input type="hidden" name="id" value={id} />
              <p className="muted text-sm">Nur nach Rücksprache mit {p.first_name}. Die Person wird abgemeldet, per Mail informiert und kann die App neu einrichten.</p>
            </Form>
          )}
          <Form action={deactivateMember} submit="Mitglied entfernen / deaktivieren" className="space-y-3">
            <input type="hidden" name="id" value={id} />
            <p className="muted text-sm">
              Ohne Buchungen wird das Mitglied komplett gelöscht, sonst deaktiviert (Login und Mails enden, Buchungen bleiben für das Kassenbuch).
            </p>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="force" className="size-5" /> Auch bei nicht ausgeglichenem Konto deaktivieren
            </label>
          </Form>
        </section>
      )}

      {!p.active && me.role === "admin" && (
        <section className="card">
          <form action={anonymizeMember}>
            <input type="hidden" name="id" value={id} />
            <button className="btn btn-danger">Name und E-Mail anonymisieren (DSGVO)</button>
          </form>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Konto-Buchungen</h2>
        <EntryTable entries={entries} names={names} canReverse={!isSelf} />
        {isSelf && <p className="muted text-sm">Eigene Buchungen kann eine andere Person stornieren.</p>}
      </section>
    </div>
  );
}
