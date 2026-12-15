import { randomInt } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export function generateTempPassword(length = 14): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export function validateNewPassword(pw: string, tempPw?: string): string | null {
  if (pw.length < 10) return "Das Passwort muss mindestens 10 Zeichen lang sein.";
  if (tempPw && pw === tempPw) return "Bitte wähle ein anderes Passwort als das vorläufige.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Bitte mindestens einen Buchstaben und eine Ziffer verwenden.";
  return null;
}

export const TEMP_PASSWORD_DAYS = 7;
