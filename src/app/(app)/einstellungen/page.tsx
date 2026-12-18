import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { FEATURE_LABELS, FOOTER_MAX, PORTION_NAME_MAX, type Feature } from "@/lib/settings";
import { Form } from "@/components/Form";
import { REGIONS } from "@/lib/holidays";
import { saveSettings } from "@/app/actions/settings";

export default async function Einstellungen() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Einstellungen</h1>
      <section className="card space-y-4">
        <Form action={saveSettings} submit="Speichern" keepValues>
          <fieldset className="space-y-3">
            <legend className="text-xl font-bold">Module</legend>
            <p className="muted text-sm">Ausgeschaltete Module verschwinden aus Menü und Seiten. Vorhandene Daten bleiben erhalten.</p>
            {(Object.keys(FEATURE_LABELS) as Feature[]).map((k) => (
              <label key={k} className="flex gap-3 items-start">
                <input type="checkbox" name={`feature_${k}`} className="size-5 mt-0.5" defaultChecked={s.features[k]} />
                <span>
                  <span className="font-semibold">{FEATURE_LABELS[k].title}</span>
                  <span className="block muted text-sm">{FEATURE_LABELS[k].hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-xl font-bold">Sicherheit und Zahlungen</legend>
            <label className="flex gap-3 items-start">
              <input type="checkbox" name="require_staff_2fa" className="size-5 mt-0.5" defaultChecked={s.requireStaff2fa} />
              <span>
                <span className="font-semibold">Zwei-Faktor-Anmeldung für Admin und Kassenwart ist Pflicht</span>
                <span className="block muted text-sm">Empfohlen. Ohne Pflicht bleibt sie freiwillig.</span>
              </span>
            </label>
            <div>
              <label className="label" htmlFor="grace_days">Kulanztage</label>
              <input id="grace_days" name="grace_days" type="number" min={0} max={365} step={1} required className="input max-w-32" defaultValue={s.graceDays} />
              <p className="muted text-sm">So viele Tage nach der Fälligkeit gilt eine Zahlung als überfällig.</p>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-xl font-bold">Portionen bei Terminen</legend>
            <label className="flex gap-3 items-start">
              <input type="checkbox" name="portions_enabled" className="size-5 mt-0.5" defaultChecked={s.portions.enabled} />
              <span>
                <span className="font-semibold">Bei der Zusage eine Anzahl abfragen</span>
                <span className="block muted text-sm">Ausgeschaltet gibt es nur „Ich komme“ oder „Ich komme nicht“, der Einkauf zeigt dann nur die Zahl der Zusagen.</span>
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="portion_singular">Bezeichnung (Einzahl)</label>
                <input id="portion_singular" name="portion_singular" required maxLength={PORTION_NAME_MAX} className="input" defaultValue={s.portions.singular} />
              </div>
              <div>
                <label className="label" htmlFor="portion_plural">Bezeichnung (Mehrzahl)</label>
                <input id="portion_plural" name="portion_plural" maxLength={PORTION_NAME_MAX} className="input" defaultValue={s.portions.plural} />
              </div>
              <div>
                <label className="label" htmlFor="portion_default">Vorauswahl</label>
                <input id="portion_default" name="portion_default" type="number" min={1} max={5} step={1} required className="input max-w-32" defaultValue={s.portions.defaultCount} />
              </div>
              <div>
                <label className="label" htmlFor="portion_max">Höchstzahl pro Person (1 bis 5)</label>
                <input id="portion_max" name="portion_max" type="number" min={1} max={5} step={1} required className="input max-w-32" defaultValue={s.portions.max} />
              </div>
            </div>
            <p className="muted text-sm">Beispiele: „Brötchen“, „Stück Kuchen“, „Pizza“. Vorhandene Antworten bleiben erhalten.</p>
          </fieldset>

          <div>
            <label className="label" htmlFor="holiday_region">Bundesland für Feiertage</label>
            <select id="holiday_region" name="holiday_region" className="input max-w-sm" defaultValue={s.holidayRegion}>
              {Object.entries(REGIONS).map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
            <p className="muted text-sm">Termine an einem gesetzlichen Feiertag werden markiert. Nur örtlich geltende Feiertage fehlen.</p>
          </div>

          <div>
            <label className="label" htmlFor="footer_text">Text im Fuß der Seite</label>
            <textarea id="footer_text" name="footer_text" rows={4} maxLength={FOOTER_MAX} className="input" defaultValue={s.footerText} />
            <p className="muted text-sm">
              Jede Zeile wird ein Absatz, Web-Adressen (https://…) werden zu Links. Der Text ist auch auf der Anmeldeseite sichtbar. Name, Version und „Anleitung“ stehen immer dort.
            </p>
          </div>
        </Form>
      </section>
    </div>
  );
}
