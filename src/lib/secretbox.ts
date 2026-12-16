import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Verschlüsselung kleiner Geheimnisse (TOTP-Schlüssel) mit AES-256-GCM.
 * Schlüssel = SHA-256 aus APP_SECRET (mindestens 32 Zeichen, zufällig, nur in .env).
 * Format: v1.<iv>.<tag>.<ciphertext> (base64url)
 */
function key(): Buffer {
  const s = process.env.APP_SECRET ?? "";
  if (s.length < 32) throw new Error("APP_SECRET fehlt oder ist kürzer als 32 Zeichen.");
  return createHash("sha256").update("teampayer:" + s).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
}

export function open(sealed: string): string {
  const [v, iv, tag, enc] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("Ungültiges Format.");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
}
