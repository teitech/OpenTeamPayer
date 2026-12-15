// Setzt für ein bestehendes Konto ein neues vorläufiges Passwort (z. B. wenn sich der einzige Admin ausgesperrt hat).
// Alle Sitzungen des Kontos werden beendet. Passwort per Mail (falls SMTP eingerichtet ist), sonst bzw. mit --ausgeben im Terminal.
// Aufruf: node --env-file=.env scripts/resend-temp-password.mjs <email> [--ausgeben]
import { db, greeting, hashPassword, tempPassword, trySendMail } from "./_common.mjs";

const email = process.argv.slice(2).find((a) => !a.startsWith("--"))?.toLowerCase();
const show = process.argv.includes("--ausgeben");
if (!email) {
  console.error("Aufruf: node --env-file=.env scripts/resend-temp-password.mjs <email> [--ausgeben]");
  process.exit(1);
}
const sql = db();
try {
  const [p] = await sql`select p.id, p.first_name, p.gender from public.profiles p
    join public.app_users u on u.id = p.id where lower(u.email) = ${email}`;
  if (!p) throw new Error("Kein Konto mit dieser E-Mail.");
  const temp = tempPassword();
  const hash = await hashPassword(temp);
  await sql.begin(async (tx) => {
    await tx`update public.app_users set password_hash = ${hash}, password_changed_at = now(), banned_until = null where id = ${p.id}`;
    await tx`update public.profiles set must_change_password = true, temp_password_expires_at = now() + interval '7 days' where id = ${p.id}`;
    await tx`delete from public.sessions where user_id = ${p.id}`;
  });
  const mailed = !show && (await trySendMail(email, "TeamPayer: Vorläufiges Passwort", [
    greeting(p.gender, p.first_name), "",
    `Anmeldung: ${process.env.APP_URL}/login`, `E-Mail: ${email}`, `Vorläufiges Passwort: ${temp}`, "",
    "Gültig 7 Tage; bei der ersten Anmeldung musst du ein eigenes Passwort festlegen.",
  ].join("\n")));
  if (mailed) console.log("Neues vorläufiges Passwort wurde per Mail an", email, "gesendet.");
  else console.log("Neues vorläufiges Passwort (7 Tage gültig):", temp);
} catch (e) {
  console.error("Fehler:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
