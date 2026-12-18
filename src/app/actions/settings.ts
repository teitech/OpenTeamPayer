"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { createAdminClient } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { isRegion, REGIONS } from "@/lib/holidays";
import { FEATURE_LABELS, FOOTER_MAX, PORTION_NAME_MAX, portionText, type Feature } from "@/lib/settings";
import type { FormState } from "./auth";

export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const footer = String(f.get("footer_text") ?? "").replace(/\r\n/g, "\n").trim();
  const grace = Number(String(f.get("grace_days") ?? "").trim() || NaN);
  if (footer.length > FOOTER_MAX) return { error: `Der Footer-Text darf höchstens ${FOOTER_MAX} Zeichen haben.` };
  if (!Number.isInteger(grace) || grace < 0 || grace > 365) return { error: "Kulanztage: bitte eine ganze Zahl von 0 bis 365 angeben." };

  const region = String(f.get("holiday_region") ?? "");
  if (!isRegion(region)) return { error: "Bitte ein Bundesland wählen." };

  const singular = String(f.get("portion_singular") ?? "").trim();
  const plural = String(f.get("portion_plural") ?? "").trim() || singular;
  const pDefault = Number(String(f.get("portion_default") ?? "").trim() || NaN);
  const pMax = Number(String(f.get("portion_max") ?? "").trim() || NaN);
  if (!singular || singular.length > PORTION_NAME_MAX || plural.length > PORTION_NAME_MAX) return { error: `Bezeichnung der Portion: 1 bis ${PORTION_NAME_MAX} Zeichen.` };
  if (!Number.isInteger(pMax) || pMax < 1 || pMax > 5) return { error: "Höchstzahl pro Person: bitte eine ganze Zahl von 1 bis 5 angeben." };
  if (!Number.isInteger(pDefault) || pDefault < 1 || pDefault > pMax) return { error: "Vorauswahl: bitte eine ganze Zahl von 1 bis zur Höchstzahl angeben." };

  const events = !!f.get("feature_events");
  const next = {
    feature_events: events,
    feature_ranking: events && !!f.get("feature_ranking"),
    feature_messages: !!f.get("feature_messages"),
    feature_payout: !!f.get("feature_payout"),
    require_staff_2fa: !!f.get("require_staff_2fa"),
    grace_days: grace,
    footer_text: footer,
    holiday_region: region,
    portions_enabled: !!f.get("portions_enabled"),
    portion_singular: singular,
    portion_plural: plural,
    portion_default: pDefault,
    portion_max: pMax,
  };

  const before = await getSettings();
  const { error } = await createAdminClient().from("app_settings").update(next).eq("id", true);
  if (error) return { error: error.message };

  const changed = [
    ...(Object.keys(FEATURE_LABELS) as Feature[])
      .filter((k) => before.features[k] !== next[`feature_${k}`])
      .map((k) => `${FEATURE_LABELS[k].title} ${next[`feature_${k}`] ? "an" : "aus"}`),
    ...(before.requireStaff2fa !== next.require_staff_2fa ? [`2FA-Pflicht ${next.require_staff_2fa ? "an" : "aus"}`] : []),
    ...(before.graceDays !== grace ? [`Kulanztage ${before.graceDays} → ${grace}`] : []),
    ...(before.holidayRegion !== region ? [`Bundesland ${REGIONS[region]}`] : []),
    ...(before.portions.enabled !== next.portions_enabled ? [`Portionen ${next.portions_enabled ? "an" : "aus"}`] : []),
    ...(before.portions.singular !== singular || before.portions.plural !== plural || before.portions.defaultCount !== pDefault || before.portions.max !== pMax
      ? [`Portionen-Einstellung (${portionText(2, { ...before.portions, singular, plural })})`] : []),
    ...(before.footerText !== footer ? ["Footer-Text"] : []),
  ];
  if (changed.length) await audit(me.id, "einstellungen_geaendert", null, { geaendert: changed.join(", ") });
  revalidatePath("/", "layout");
  return { ok: "Gespeichert." };
}
