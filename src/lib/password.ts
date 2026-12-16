import { randomInt } from "node:crypto";
import { checkPassword, type PersonalInfo } from "./passwordpolicy";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** Zufälliges vorläufiges Passwort (16 Zeichen ≈ 92 Bit). */
export function generateTempPassword(length = 16): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

/** Prüft ein neues Passwort nach den Regeln aus passwordpolicy.ts. Liefert eine Fehlermeldung oder null. */
export function validateNewPassword(pw: string, info: PersonalInfo = {}, previousPw?: string): string | null {
  if (previousPw && pw === previousPw) return "Bitte wähle ein anderes Passwort als das bisherige.";
  const r = checkPassword(pw, info);
  return r.ok ? null : r.message;
}

export const TEMP_PASSWORD_DAYS = 7;
