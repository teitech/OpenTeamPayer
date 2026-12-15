// Legt den ersten Admin an und schickt das vorläufige Passwort per Mail (lokal: Mailpit).
// Aufruf: node --env-file=.env.local scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

const [email, first_name, last_name, gender] = process.argv.slice(2);
if (!email || !first_name || !last_name || !["m", "w", "d"].includes(gender)) {
  console.error("Aufruf: node --env-file=.env.local scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d>");
  process.exit(1);
}
const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const temp = Array.from({ length: 14 }, () => A[randomInt(A.length)]).join("");

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const { data: model } = await sb.from("payment_models").select("id").eq("name", "Meister").single();
const { data: u, error } = await sb.auth.admin.createUser({ email: email.toLowerCase(), password: temp, email_confirm: true });
if (error) throw error;
const { error: pe } = await sb.from("profiles").insert({
  id: u.user.id, first_name, last_name, email: email.toLowerCase(), gender, role: "admin",
  payment_model_id: model.id, schedule: "pausiert", must_change_password: true,
  temp_password_expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
});
if (pe) { await sb.auth.admin.deleteUser(u.user.id); throw pe; }

const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) });
await t.sendMail({
  from: process.env.MAIL_FROM, to: email, subject: "Willkommen bei TeamPayer (Admin)",
  text: `Anmeldung: ${process.env.APP_URL}/login\nE-Mail: ${email}\nVorläufiges Passwort: ${temp}\n(7 Tage gültig, muss beim ersten Login geändert werden)`,
});
console.log("Admin angelegt. Das vorläufige Passwort steht in der Willkommens-Mail (Mailpit: http://localhost:8025).");
