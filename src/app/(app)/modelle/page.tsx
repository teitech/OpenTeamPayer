import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Field, Form } from "@/components/Form";
import { deleteModel, saveModel } from "@/app/actions/models";

type Prices = { price_quarterly: number | string | null; price_half_yearly: number | string | null; price_yearly: number | string | null };
const fmt = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" ? "" : Number(v).toFixed(2));

function SpecialPrices({ model }: { model?: Prices }) {
  return (
    <div className="space-y-2">
      <p className="muted text-sm">Sonderpreis pro Zahlung (optional, leer = Monatsbeitrag × Monate):</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Vierteljährlich in €" name="price_quarterly" type="number" required={false} defaultValue={fmt(model?.price_quarterly)} />
        <Field label="Halbjährlich in €" name="price_half_yearly" type="number" required={false} defaultValue={fmt(model?.price_half_yearly)} />
        <Field label="Jährlich in €" name="price_yearly" type="number" required={false} defaultValue={fmt(model?.price_yearly)} />
      </div>
    </div>
  );
}

function Guide() {
  return (
    <details open className="card">
      <summary className="cursor-pointer text-xl font-bold">So funktionieren Zahlungsmodelle</summary>
      <div className="mt-3 space-y-4">
        <p>
          Ein Zahlungsmodell ist eine Preisgruppe, zum Beispiel „Meister“ oder „Azubi“. Jedes Mitglied hat ein Modell und eine Zahlungsfälligkeit
          (monatlich, vierteljährlich, halbjährlich oder jährlich). Zum Fälligkeitstag bucht die App automatisch den Betrag, der sich aus dem Modell ergibt.
        </p>

        <div className="space-y-2">
          <h3 className="font-bold">Was die Felder bewirken</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Monatsbeitrag:</strong> Der Betrag bei monatlicher Zahlung. Er ist auch die Grundlage für die anderen Fälligkeiten, solange du dort keinen
              Sonderpreis einträgst.
            </li>
            <li>
              <strong>Sonderpreis (optional):</strong> Ein fester Betrag pro Zahlung für „vierteljährlich“, „halbjährlich“ oder „jährlich“. Damit kannst du
              runde Beträge festlegen, zum Beispiel 25 € im Vierteljahr.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold">Eintragen oder leer lassen</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Sonderpreis eingetragen:</strong> Genau dieser Betrag wird bei dieser Fälligkeit gebucht.
            </li>
            <li>
              <strong>Sonderpreis leer:</strong> Die App rechnet Monatsbeitrag × 3 (vierteljährlich), × 6 (halbjährlich) bzw. × 12 (jährlich).
            </li>
            <li>
              <strong>0 € eingetragen</strong> heißt „kostenlos“. Wer die Berechnung aus dem Monatsbeitrag will, muss das Feld ganz leer lassen.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold">Beispiel: Monatsbeitrag 8,50 €</h3>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Fälligkeit</th>
                  <th className="text-right">Sonderpreise leer</th>
                  <th className="text-right">Vierteljahr = 25 €</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Monatlich</td><td className="text-right">8,50 €</td><td className="text-right">8,50 €</td></tr>
                <tr><td>Vierteljährlich</td><td className="text-right">25,50 €<span className="muted block text-sm">3 × 8,50 €</span></td><td className="text-right font-semibold">25,00 €</td></tr>
                <tr><td>Halbjährlich</td><td className="text-right">51,00 €<span className="muted block text-sm">6 × 8,50 €</span></td><td className="text-right">51,00 €</td></tr>
                <tr><td>Jährlich</td><td className="text-right">102,00 €<span className="muted block text-sm">12 × 8,50 €</span></td><td className="text-right">102,00 €</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold">Gut zu wissen</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>Eine Änderung gilt nur für künftige Fälligkeiten. Forderungen, die schon gebucht sind, bleiben unverändert.</li>
            <li>Die Änderung gilt für alle Mitglieder dieses Modells. Wer einen anderen Preis braucht, bekommt ein eigenes Modell, zum Beispiel „Meister ermäßigt“.</li>
            <li>Ein Modell lässt sich nur löschen, wenn ihm kein Mitglied mehr zugeordnet ist.</li>
            <li>Beim Anlegen oder Ändern eines Mitglieds steht hinter jedem Modell der Preis zur gewählten Fälligkeit. So siehst du sofort, was gebucht wird.</li>
            <li>Mitglieder mit der Fälligkeit „pausiert“ zahlen nichts, egal welches Modell sie haben.</li>
          </ul>
        </div>
      </div>
    </details>
  );
}

export default async function Modelle() {
  await requireStaff();
  const { data } = await createAdminClient().from("payment_models").select("*").order("monthly_amount", { ascending: false });
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Zahlungsmodelle</h1>
      <Guide />
      {(data ?? []).map((m) => (
        <section key={m.id} className="card space-y-3">
          <Form action={saveModel} submit="Speichern" keepValues>
            <input type="hidden" name="id" value={m.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" name="name" defaultValue={m.name} />
              <Field label="Monatsbeitrag in €" name="monthly_amount" type="number" defaultValue={Number(m.monthly_amount).toFixed(2)} />
            </div>
            <SpecialPrices model={m} />
          </Form>
          <Form action={deleteModel} submit="Löschen" className="space-y-2">
            <input type="hidden" name="id" value={m.id} />
          </Form>
        </section>
      ))}
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">Neues Modell</h2>
        <Form action={saveModel} submit="Anlegen">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" name="name" />
            <Field label="Monatsbeitrag in €" name="monthly_amount" type="number" />
          </div>
          <SpecialPrices />
        </Form>
      </section>
    </div>
  );
}
