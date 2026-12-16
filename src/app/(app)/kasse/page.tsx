import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { Field, Form } from "@/components/Form";
import { bookCash } from "@/app/actions/ledger";
import { fmtDate, fmtDateTime, fmtEuro } from "@/lib/format";
import { todayBerlin } from "@/lib/schedule";

export default async function Kasse() {
  await requireStaff();
  const admin = createAdminClient();
  const { data } = await admin
    .from("cash_book")
    .select("id, kind, amount, booking_date, note, member_ledger_id, reverses_id, created_by, created_at")
    .order("booking_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = data ?? [];
  const bookerIds = [...new Set(rows.map((r) => r.created_by).filter(Boolean))] as string[];
  const { data: bookers } = bookerIds.length
    ? await admin.from("profiles").select("id, first_name, last_name").in("id", bookerIds)
    : { data: [] };
  const bookerName = Object.fromEntries((bookers ?? []).map((p) => [p.id, `${p.first_name} ${p.last_name}`]));
  const { data: all } = await admin.from("cash_book").select("amount");
  const saldo = (all ?? []).reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100;
  const reversedIds = new Set(rows.filter((r) => r.reverses_id).map((r) => r.reverses_id));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Kasse</h1>
      <section className="card">
        <p className="muted font-semibold">Kassenstand (bestätigte Einzahlungen − Ausgaben)</p>
        <p className="text-4xl font-extrabold text-mint">{fmtEuro(saldo)}</p>
      </section>
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Ein-/Auszahlung buchen</h2>
        <p className="muted text-sm">Für Buchungen ohne Mitglied, z. B. Anfangsbestand, Einkauf Frühstück oder Spende. Bemerkung ist Pflicht.</p>
        <Form action={bookCash} submit="Buchen">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="label" htmlFor="direction">Art</label>
              <select id="direction" name="direction" className="input">
                <option value="aus">Ausgabe</option>
                <option value="ein">Einzahlung</option>
              </select>
            </div>
            <Field label="Betrag in €" name="amount" type="number" />
            <Field label="Datum" name="date" type="date" defaultValue={todayBerlin()} />
            <Field label="Bemerkung" name="note" />
          </div>
        </Form>
      </section>
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Kassenbuch</h2>
        <div className="overflow-x-auto">
          <table className="table table-stack">
            <thead><tr><th>Datum</th><th>Art</th><th>Bemerkung</th><th>Gebucht von</th><th className="text-right">Betrag</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={reversedIds.has(r.id) ? "opacity-60" : ""}>
                  <td data-col="date">{fmtDate(r.booking_date)}</td>
                  <td data-col="kind" className="capitalize">{r.kind}{reversedIds.has(r.id) && <span className="badge ml-2">storniert</span>}</td>
                  <td data-col="note">{r.note}</td>
                  <td data-col="extra" data-label="Gebucht von">
                    {r.created_by ? bookerName[r.created_by] ?? "–" : "–"}
                    <span className="muted block text-sm">{fmtDateTime(r.created_at)}</span>
                  </td>
                  <td data-col="amount" className={`text-right font-semibold ${Number(r.amount) < 0 ? "text-danger" : "text-mint"}`}>{fmtEuro(Number(r.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
