"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { createAdminClient } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { isRegion, REGIONS } from "@/lib/holidays";
import { FEATURE_LABELS, FOOTER_MAX, type Feature } from "@/lib/settings";
import type { FormState } from "./auth";

export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const footer = String(f.get("footer_text") ?? "").replace(/\r\n/g, "\n").trim();
  const grace = Number(String(f.get("grace_days") ?? "").trim() || NaN);
  if (footer.length > FOOTER_MAX) return { error: `Der Footer-Text darf höchstens ${FOOTER_MAX} Zeichen haben.` };
  if (!Number.isInteger(grace) || grace < 0 || grace > 365) return { error: "Kulanztage: bitte eine ganze Zahl von 0 bis 365 angeben." };

  const region = String(f.get("holiday_region") ?? "");
  if (!isRegion(region)) return { error: "Bitte ein Bundesland wählen." };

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
    ...(before.footerText !== footer ? ["Footer-Text"] : []),
  ];
  if (changed.length) await audit(me.id, "einstellungen_geaendert", null, { geaendert: changed.join(", ") });
  revalidatePath("/", "layout");
  return { ok: "Gespeichert." };
}
