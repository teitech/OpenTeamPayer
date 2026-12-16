/** Landesweite gesetzliche Feiertage aller 16 Bundesländer (ohne nur örtlich geltende und einmalige Feiertage). */
import { addDays } from "./schedule";

export const REGIONS = {
  BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen",
  MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland",
  SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
} as const;
export type Region = keyof typeof REGIONS;
export const DEFAULT_REGION: Region = "NI";
export const isRegion = (v: unknown): v is Region => typeof v === "string" && Object.hasOwn(REGIONS, v);

/** Ostersonntag (Gauß) als YYYY-MM-DD. */
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Buß- und Bettag: der Mittwoch zwischen dem 16. und 22. November. */
function repentanceDay(year: number): string {
  const weekday = new Date(Date.UTC(year, 10, 22)).getUTCDay();
  return addDays(`${year}-11-22`, -((weekday - 3 + 7) % 7));
}

/** Name des gesetzlichen Feiertags im Bundesland oder null. */
export function holidayName(iso: string, region: Region = DEFAULT_REGION): string | null {
  const year = Number(iso.slice(0, 4));
  const day = iso.slice(5);
  const is = (...r: Region[]) => r.includes(region);

  if (day === "01-01") return "Neujahr";
  if (day === "01-06" && is("BW", "BY", "ST")) return "Heilige Drei Könige";
  if (day === "03-08" && is("BE", "MV")) return "Internationaler Frauentag";
  if (day === "05-01") return "Tag der Arbeit";
  if (day === "08-15" && is("SL")) return "Mariä Himmelfahrt";
  if (day === "09-20" && is("TH")) return "Weltkindertag";
  if (day === "10-03") return "Tag der Deutschen Einheit";
  if (day === "10-31" && is("BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH")) return "Reformationstag";
  if (day === "11-01" && is("BW", "BY", "NW", "RP", "SL")) return "Allerheiligen";
  if (day === "12-25") return "1. Weihnachtstag";
  if (day === "12-26") return "2. Weihnachtstag";
  if (is("SN") && iso === repentanceDay(year)) return "Buß- und Bettag";

  const easter = easterSunday(year);
  const moving: [number, string, boolean][] = [
    [-2, "Karfreitag", true],
    [0, "Ostersonntag", is("BB")],
    [1, "Ostermontag", true],
    [39, "Christi Himmelfahrt", true],
    [49, "Pfingstsonntag", is("BB")],
    [50, "Pfingstmontag", true],
    [60, "Fronleichnam", is("BW", "BY", "HE", "NW", "RP", "SL")],
  ];
  for (const [offset, name, applies] of moving) if (applies && addDays(easter, offset) === iso) return name;
  return null;
}
