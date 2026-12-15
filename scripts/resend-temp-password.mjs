// Setzt für ein bestehendes Konto ein neues vorläufiges Passwort und schickt es per Mail.
// Aufruf: node --env-file=.env.prod.local scripts/resend-temp-password.mjs <email>
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

const email = process.argv[2]?.toLowerCase();
if (!email) { console.error("Aufruf: node --env-file=<env> scripts/resend-temp-password.mjs <email>"); process.exit(1); }

const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const temp = Array.from({ length: 14 }, () => A[randomInt(A.length)]).join("");
const port = Number(process.env.SMTP_PORT);
const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port, secure: port === 465,
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
});
await transport.verify(); // bricht ab, bevor ein Passwort geändert wird, wenn SMTP nicht funktioniert

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: p } = await sb.from("profiles").select("id, first_name, gender").eq("email", email).single();
if (!p) { console.error("Kein Konto mit dieser E-Mail."); process.exit(1); }
const { error } = await sb.auth.admin.updateUserById(p.id, { password: temp });
if (error) throw error;
await sb.from("profiles").update({
  must_change_password: true, temp_password_expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
}).eq("id", p.id);

const hello = p.gender === "m" ? `Lieber ${p.first_name},` : p.gender === "w" ? `Liebe ${p.first_name},` : `Hallo ${p.first_name},`;
await transport.sendMail({
  from: process.env.MAIL_FROM, to: email, subject: "TeamPayer: Vorläufiges Passwort",
  text: `${hello}\n\nAnmeldung: ${process.env.APP_URL}/login\nE-Mail: ${email}\nVorläufiges Passwort: ${temp}\n\nGültig 7 Tage; beim ersten Login musst du ein eigenes Passwort festlegen.`,
});
console.log("Neues vorläufiges Passwort wurde per Mail an", email, "gesendet.");
