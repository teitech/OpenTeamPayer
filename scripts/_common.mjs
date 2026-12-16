// Gemeinsame Helfer für die Verwaltungs-Skripte (nicht Teil der App).
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import postgres from "postgres";

export function db() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL fehlt.");
    process.exit(1);
  }
  return postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
}

const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
export const tempPassword = () => Array.from({ length: 16 }, () => A[randomInt(A.length)]).join("");
export const hashPassword = (pw) => bcrypt.hash(pw, 12);
export const greeting = (g, n) => (g === "m" ? `Lieber ${n},` : g === "w" ? `Liebe ${n},` : `Hallo ${n},`);

/** Mail senden, wenn SMTP eingerichtet ist. Liefert false, wenn nicht oder wenn der Versand scheitert
 *  (dann zeigt das aufrufende Skript das Passwort an, sonst wäre es verloren). */
export async function trySendMail(to, subject, text) {
  if (!process.env.SMTP_HOST) return false;
  const port = Number(process.env.SMTP_PORT ?? 587);
  try {
    const t = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await t.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    return true;
  } catch (e) {
    console.warn("Mailversand fehlgeschlagen:", e.message);
    return false;
  }
}
