// Setzt für ein bestehendes Konto ein neues vorläufiges Passwort (z. B. wenn sich der einzige Admin ausgesperrt hat).
// Alle Sitzungen des Kontos werden beendet. Passwort per Mail (falls SMTP eingerichtet ist), sonst bzw. mit --ausgeben im Terminal.
// Mit --zwei-faktor-aus wird zusätzlich die Zwei-Faktor-Anmeldung zurückgesetzt (Handy UND Codes verloren).
// Aufruf: node --env-file=.env scripts/resend-temp-password.mjs <email> [--ausgeben] [--zwei-faktor-aus]
import { db, greeting, hashPassword, tempPassword, trySendMail } from "./_common.mjs";

const email = process.argv.slice(2).find((a) => !a.startsWith("--"))?.toLowerCase();
const show = process.argv.includes("--ausgeben");
const reset2fa = process.argv.includes("--zwei-faktor-aus");
if (!email) {
  console.error("Aufruf: node --env-file=.env scripts/resend-temp-password.mjs <email> [--ausgeben] [--zwei-faktor-aus]");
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
    if (reset2fa) {
      await tx`update public.app_users set totp_secret_enc = null, totp_pending_enc = null, totp_enabled_at = null, totp_last_step = null where id = ${p.id}`;
      await tx`delete from public.recovery_codes where user_id = ${p.id}`;
      await tx`delete from public.login_challenges where user_id = ${p.id}`;
      await tx`insert into public.audit_log (actor_id, action, target_id) values (null, 'zwei_faktor_zurueckgesetzt', ${p.id})`;
    }
  });
  const mailed = !show && (await trySendMail(email, "OpenTeamPayer: Vorläufiges Passwort", [
    greeting(p.gender, p.first_name), "",
    `Anmeldung: ${process.env.APP_URL}/login`, `E-Mail: ${email}`, `Vorläufiges Passwort: ${temp}`, "",
    "Gültig 7 Tage; bei der ersten Anmeldung musst du ein eigenes Passwort festlegen.",
  ].join("\n")));
  if (mailed) console.log("Neues vorläufiges Passwort wurde per Mail an", email, "gesendet.");
  else console.log("Neues vorläufiges Passwort (7 Tage gültig):", temp);
  if (reset2fa) console.log("Zwei-Faktor-Anmeldung zurückgesetzt.");
} catch (e) {
  console.error("Fehler:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
