import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

export type Gender = "m" | "w" | "d";

export function greeting(gender: Gender, firstName: string): string {
  if (gender === "m") return `Lieber ${firstName},`;
  if (gender === "w") return `Liebe ${firstName},`;
  return `Hallo ${firstName},`;
}

export const ROLE_LABELS: Record<"admin" | "kassenwart" | "mitglied", Record<Gender, string>> = {
  admin: { m: "Admin", w: "Admin", d: "Admin" },
  kassenwart: { m: "Kassenwart", w: "Kassenwartin", d: "Kassenwart:in" },
  mitglied: { m: "Teammitglied", w: "Teammitglied", d: "Teammitglied" },
};

const eur = (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);
export const formatEuro = eur;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Absender: MAIL_FROM, falls es eine Adresse enthält; sonst Name + SMTP_USER (Schutz vor abgeschnittenen Werten wie nur "OpenTeamPayer"). */
export function fromAddress(): string {
  const f = (process.env.MAIL_FROM ?? "").trim();
  if (f.includes("@")) return f;
  const user = process.env.SMTP_USER;
  return user ? `${f || "OpenTeamPayer"} <${user}>` : f;
}

let transporter: Transporter | null = null;
function getTransporter() {
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transporter;
}

export async function sendMail(to: string | string[], subject: string, lines: string[], opts: { replyTo?: string } = {}) {
  const text = lines.join("\n");
  const html = lines.map((l) => (l === "" ? "<br>" : `<p style="margin:0 0 8px">${esc(l)}</p>`)).join("");
  try {
    const info = await getTransporter().sendMail({ from: fromAddress(), to, subject, text, html, replyTo: opts.replyTo });
    // Nur Metadaten ins Laufzeitprotokoll, nie den Mailtext (enthält Passwörter).
    console.log("[mail] gesendet", JSON.stringify({ subject, accepted: info.accepted, rejected: info.rejected, response: info.response, from: fromAddress() }));
  } catch (err) {
    console.error("[mail] FEHLER", JSON.stringify({ subject, to, code: (err as { code?: string }).code, message: (err as Error).message }));
    throw err;
  }
}

const privacyNote =
  "Hinweis zum Datenschutz: In der Mitgliederliste sehen alle Teammitglieder nur ein Icon, wenn jemand mit der Zahlung im Verzug ist – keine Beträge. Zweck ist die gemeinsame Erinnerung an die Teamkasse.";

export async function sendWelcome(p: { email: string; gender: Gender; first_name: string }, tempPassword: string) {
  const url = process.env.APP_URL ?? "";
  await sendMail(p.email, "Willkommen bei OpenTeamPayer", [
    greeting(p.gender, p.first_name),
    "",
    "dein Zugang zur OpenTeamPayer-Teamkasse wurde angelegt.",
    `Anmeldung: ${url}/login`,
    `E-Mail: ${p.email}`,
    `Vorläufiges Passwort: ${tempPassword}`,
    "",
    "Das vorläufige Passwort ist 7 Tage gültig. Nach der ersten Anmeldung musst du ein eigenes, sicheres Passwort (mindestens 12 Zeichen, gern ein kurzer Satz) festlegen.",
    "",
    privacyNote,
  ]);
}

export async function sendPasswordReset(p: { email: string; gender: Gender; first_name: string }, tempPassword: string) {
  const url = process.env.APP_URL ?? "";
  await sendMail(p.email, "OpenTeamPayer: Neues vorläufiges Passwort", [
    greeting(p.gender, p.first_name),
    "",
    "dein Passwort wurde zurückgesetzt.",
    `Anmeldung: ${url}/login`,
    `Vorläufiges Passwort: ${tempPassword}`,
    "Es ist 7 Tage gültig; du musst nach der Anmeldung ein neues Passwort festlegen.",
  ]);
}

/** Sicherheitshinweis an die Person (Passwort/2FA/E-Mail geändert). Fehler werden nur protokolliert. */
export async function sendSecurityNotice(p: { email: string; gender: Gender; first_name: string }, what: string) {
  const when = new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
  try {
    await sendMail(p.email, "OpenTeamPayer: Sicherheitshinweis zu deinem Konto", [
      greeting(p.gender, p.first_name),
      "",
      `${what} (${when} Uhr).`,
      "",
      "Warst du das? Dann ist alles in Ordnung und du musst nichts tun.",
      "Falls nicht: Setze sofort über „Passwort vergessen?“ ein neues Passwort und melde dich bei Kassenwart oder Admin.",
    ]);
  } catch {
    // Hinweis-Mail ist nicht kritisch; Fehler steht im Server-Protokoll.
  }
}
