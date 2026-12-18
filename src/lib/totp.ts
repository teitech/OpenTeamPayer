import { createHash, randomInt } from "node:crypto";
import { Secret, TOTP } from "otpauth";

/** TOTP nach RFC 6238 (SHA-1, 6 Stellen, 30 s): funktioniert mit allen gängigen Authenticator-Apps. */
export const TOTP_PERIOD = 30;
const ISSUER = "OpenTeamPayer";

export function newTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretBase32: string, label = "") {
  return new TOTP({ issuer: ISSUER, label, algorithm: "SHA1", digits: 6, period: TOTP_PERIOD, secret: Secret.fromBase32(secretBase32) });
}

/** otpauth://-Adresse für den QR-Code. */
export function totpUri(secretBase32: string, account: string): string {
  return totp(secretBase32, account).toString();
}

/**
 * Prüft einen 6-stelligen Code (±1 Zeitfenster Toleranz). Liefert den Zeitschritt des Codes oder null.
 * lastStep verhindert, dass derselbe Code zweimal benutzt wird.
 */
export function verifyTotp(secretBase32: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return null;
  const delta = totp(secretBase32).validate({ token, window: 1, timestamp: now });
  if (delta === null) return null;
  const step = Math.floor(now / 1000 / TOTP_PERIOD) + delta;
  if (lastStep !== null && step <= lastStep) return null;
  return step;
}

/** Aktueller Code (nur für Tests). */
export function currentTotp(secretBase32: string, now = Date.now()): string {
  return totp(secretBase32).generate({ timestamp: now });
}

const RC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/** 10 Wiederherstellungscodes der Form xxxxx-xxxxx (≈ 49 Bit). */
export function newRecoveryCodes(n = 10): string[] {
  const part = () => Array.from({ length: 5 }, () => RC_ALPHABET[randomInt(RC_ALPHABET.length)]).join("");
  return Array.from({ length: n }, () => `${part()}-${part()}`);
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toLowerCase().replace(/[\s-]/g, "");
}

export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update("rc:" + normalizeRecoveryCode(code)).digest("hex");
}
