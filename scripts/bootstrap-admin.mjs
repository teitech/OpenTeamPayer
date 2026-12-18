// Legt den ersten Admin an. Das vorläufige Passwort kommt per Mail (falls SMTP eingerichtet ist),
// sonst bzw. mit --ausgeben wird es hier im Terminal angezeigt.
// Aufruf: node --env-file=.env scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d> [--ausgeben]
import { db, greeting, hashPassword, tempPassword, trySendMail } from "./_common.mjs";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const show = process.argv.includes("--ausgeben");
const [rawEmail, first_name, last_name, gender] = args;
if (!rawEmail || !first_name || !last_name || !["m", "w", "d"].includes(gender)) {
  console.error("Aufruf: node --env-file=.env scripts/bootstrap-admin.mjs <email> <vorname> <nachname> <m|w|d> [--ausgeben]");
  process.exit(1);
}
const email = rawEmail.toLowerCase();
const sql = db();
const temp = tempPassword();
try {
  const [model] = await sql`select id from public.payment_models order by monthly_amount desc, name limit 1`;
  if (!model) throw new Error("Kein Zahlungsmodell vorhanden. Wurden die Migrationen eingespielt (scripts/migrate.mjs)?");
  const hash = await hashPassword(temp);
  await sql.begin(async (tx) => {
    const [u] = await tx`insert into public.app_users (email, password_hash) values (${email}, ${hash}) returning id`;
    await tx`insert into public.profiles (id, first_name, last_name, email, gender, role, payment_model_id, schedule,
        must_change_password, temp_password_expires_at)
      values (${u.id}, ${first_name}, ${last_name}, ${email}, ${gender}, 'admin', ${model.id}, 'pausiert',
        true, now() + interval '7 days')`;
  });
  let mailed = false;
  if (!show) {
    mailed = await trySendMail(email, "Willkommen bei OpenTeamPayer (Admin)", [
      greeting(gender, first_name), "",
      `Anmeldung: ${process.env.APP_URL}/login`, `E-Mail: ${email}`, `Vorläufiges Passwort: ${temp}`,
      "(7 Tage gültig, muss bei der ersten Anmeldung geändert werden)",
    ].join("\n"));
  }
  console.log("Admin angelegt:", email);
  if (mailed) console.log("Das vorläufige Passwort wurde per Mail verschickt.");
  else console.log("Vorläufiges Passwort (7 Tage gültig, bei der ersten Anmeldung ändern):", temp);
} catch (e) {
  console.error(e.code === "23505" ? "Diese E-Mail-Adresse ist bereits vergeben." : "Fehler: " + e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
