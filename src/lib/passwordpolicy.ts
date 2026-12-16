import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import * as common from "@zxcvbn-ts/language-common";
import * as de from "@zxcvbn-ts/language-de";

/**
 * Passwortregeln (gleich im Browser für die Stärkeanzeige und auf dem Server für die Prüfung):
 * mindestens 12 Zeichen, keine Pflicht zu Sonderzeichen, aber ausreichend schwer zu erraten
 * (zxcvbn-Score ≥ 3 mit Listen häufiger Passwörter und deutscher Wörter), kein Name, keine E-Mail, nicht "TeamPayer".
 */
export const MIN_LENGTH = 12;
export const MIN_SCORE = 3;

let zxcvbn: ZxcvbnFactory | null = null;
function engine() {
  zxcvbn ??= new ZxcvbnFactory({
    dictionary: { ...common.dictionary, ...de.dictionary },
    graphs: common.adjacencyGraphs,
    translations: de.translations,
  });
  return zxcvbn;
}

export type PersonalInfo = { firstName?: string; lastName?: string; email?: string };

function personalWords(info: PersonalInfo): string[] {
  const local = (info.email ?? "").split("@")[0];
  return [info.firstName, info.lastName, local, ...local.split(/[._\-+]/), "teampayer"]
    .map((w) => (w ?? "").trim().toLowerCase())
    .filter((w) => w.length >= 3);
}

export type Strength = { score: number; ok: boolean; message: string | null };

/** Bewertet ein Passwort. message ist der Grund, warum es nicht reicht (oder null). */
export function checkPassword(pw: string, info: PersonalInfo = {}): Strength {
  if (pw.length < MIN_LENGTH) return { score: 0, ok: false, message: `Mindestens ${MIN_LENGTH} Zeichen (gern ein kurzer Satz).` };
  if (pw.length > 200) return { score: 0, ok: false, message: "Höchstens 200 Zeichen." };
  const lower = pw.toLowerCase();
  const words = personalWords(info);
  const hit = words.find((w) => lower.includes(w));
  if (hit) return { score: 0, ok: false, message: hit === "teampayer" ? "Bitte nicht „TeamPayer“ verwenden." : "Bitte keinen Namen und keinen Teil der E-Mail-Adresse verwenden." };
  if (new Set(lower).size <= 3) return { score: 0, ok: false, message: "Zu viele Wiederholungen. Bitte abwechslungsreicher." };
  const r = engine().check(pw, words);
  if (r.score < MIN_SCORE) {
    return { score: r.score, ok: false, message: r.feedback.warning || "Zu leicht zu erraten. Tipp: mehrere Wörter zu einem Satz verbinden." };
  }
  return { score: r.score, ok: true, message: null };
}
