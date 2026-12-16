/** Einstellungen pro Installation (reine Logik, ohne Datenbank). */
import { DEFAULT_REGION, isRegion, type Region } from "./holidays";

export type Feature = "events" | "ranking" | "messages" | "payout";

export type Settings = {
  features: Record<Feature, boolean>;
  footerText: string;
  graceDays: number;
  requireStaff2fa: boolean;
  holidayRegion: Region;
};

export const FOOTER_MAX = 1000;

export const FEATURE_LABELS: Record<Feature, { title: string; hint: string }> = {
  events: { title: "Termine & Einkauf", hint: "Termine mit Zu-/Absagen, Einkäufer und Erinnerungsmails." },
  ranking: { title: "Ranking", hint: "Punkte fürs Einkaufen. Nur zusammen mit „Termine & Einkauf“ möglich." },
  messages: { title: "Nachricht & Bekanntmachung", hint: "Nachrichten an Admin/Kassenwart und der Hinweis auf der Übersicht." },
  payout: { title: "Auszahlung & Vorschuss", hint: "Guthaben bar auszahlen und Geld aus der Kasse leihen." },
};

export const DISABLED_MESSAGE = "Diese Funktion ist in den Einstellungen ausgeschaltet.";

type Row = Partial<Record<`feature_${Feature}`, boolean>> & { footer_text?: string; grace_days?: number; require_staff_2fa?: boolean; holiday_region?: string };

export function toSettings(row: Row | null | undefined): Settings {
  const events = row?.feature_events !== false;
  return {
    features: {
      events,
      ranking: events && row?.feature_ranking !== false,
      messages: row?.feature_messages !== false,
      payout: row?.feature_payout !== false,
    },
    footerText: row?.footer_text ?? "",
    graceDays: row?.grace_days ?? 7,
    requireStaff2fa: row?.require_staff_2fa !== false,
    holidayRegion: isRegion(row?.holiday_region) ? row.holiday_region : DEFAULT_REGION,
  };
}

export type TextPart = { text: string; href?: string };

/** Zerlegt eine Zeile in Text und Links (nur http/https; Satzzeichen am Ende gehören nicht zum Link). */
export function linkify(line: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of line.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    const url = m[0].replace(/[.,;:!?)\]]+$/, "");
    if (m.index > last) parts.push({ text: line.slice(last, m.index) });
    parts.push({ text: url.replace(/^https?:\/\//, "").replace(/\/$/, ""), href: url });
    last = m.index + url.length;
  }
  if (last < line.length) parts.push({ text: line.slice(last) });
  return parts;
}
