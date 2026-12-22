// E2E-Prüfung gegen eine LOKALE Test-Datenbank: Rechte (RLS/Grants), Buchungslogik, Cron, Anmeldung.
// Legt Testkonten (test-…@teampayer.test) an und entfernt sie am Ende wieder.
// Voraussetzung: App läuft auf APP_URL (npm run dev), Datenbank migriert.
// Aufruf: node --env-file=.env.local scripts/e2e-check.mjs
import { db, hashPassword, tempPassword } from "./_common.mjs";

const svc = db();
const BASE = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const PW = tempPassword() + "7";
let fails = 0;
const check = (name, ok, extra = "") => { console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : " " + extra)); if (!ok) fails++; };
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const tryErr = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

/** Abfrage als Person (wie createClient() in der App): Rolle authenticated + auth.uid(). */
const asUser = (id, fn) => svc.begin(async (tx) => {
  await tx`set local role authenticated`;
  await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: id })}, true)`;
  return fn(tx);
});

const created = [];
async function cleanup() {
  if (!created.length) return;
  await svc.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`delete from public.cash_book where created_by = any(${created})`;
    await tx`delete from public.member_ledger where member_id = any(${created}) or created_by = any(${created})`;
    await tx`delete from public.mail_log where member_id = any(${created})`.catch(() => {});
    await tx`delete from public.notifications where member_id = any(${created})`.catch(() => {});
    await tx`delete from public.profiles where id = any(${created})`;
    await tx`delete from public.audit_log where action = 'e2e_test'`;
    await tx`delete from public.app_users where id = any(${created})`;
  });
}

try {
  const models = await svc`select id, name from public.payment_models`;
  const m = Object.fromEntries(models.map((x) => [x.name, x.id]));
  const stamp = Date.now().toString(36);
  const hash = await hashPassword(PW);
  const mk = async (tag, role, model, schedule, next) => {
    const email = `test-${tag.toLowerCase()}-${stamp}@teampayer.test`;
    const [u] = await svc`insert into public.app_users (email, password_hash) values (${email}, ${hash}) returning id`;
    created.push(u.id);
    await svc`insert into public.profiles (id, first_name, last_name, email, gender, role, payment_model_id, schedule, next_due_date, due_day, must_change_password)
      values (${u.id}, ${tag}, 'Test', ${email}, 'd', ${role}, ${m[model]}, ${schedule}, ${next}, ${next ? Number(next.slice(8)) : null}, false)`;
    return { id: u.id, email };
  };
  const adm = await mk("Admin", "admin", "Meister", "pausiert", null);
  const kw = await mk("Kasse", "kassenwart", "Meister", "pausiert", null);
  const mem = await mk("Mitglied", "mitglied", "Azubi", "monatlich", daysAgo(10));
  const mem2 = await mk("Zweit", "mitglied", "Meister", "vierteljaehrlich", today);

  // --- Cron ---
  const auth = { Authorization: "Bearer " + process.env.CRON_SECRET };
  const cron = await fetch(BASE + "/api/cron/daily", { headers: auth });
  const cj = await cron.json();
  check("Cron: Status 200", cron.status === 200, JSON.stringify(cj));
  console.log("  Cron-Ergebnis:", JSON.stringify(cj));
  const bad = await fetch(BASE + "/api/cron/daily", { headers: { Authorization: "Bearer falsch" } });
  check("Cron: falsches Secret -> 401", bad.status === 401);
  const cj2 = await (await fetch(BASE + "/api/cron/daily", { headers: auth })).json();
  check("Cron: zweiter Lauf idempotent", cj2.claims === 0 && cj2.dueMails === 0 && cj2.reminders === 0 && cj2.staffMails === 0, JSON.stringify(cj2));

  const ledger = (id) => svc`select * from public.member_ledger where member_id = ${id}`;
  // Erwartete Beträge aus den Zahlungsmodellen dieser Datenbank (Sonderpreise berücksichtigt)
  const [pr] = await svc`select
      (select monthly_amount from public.payment_models where name = 'Azubi') as azubi,
      (select coalesce(price_quarterly, monthly_amount * 3) from public.payment_models where name = 'Meister') as meister_q`;
  const AZ = Number(pr.azubi), MQ = Number(pr.meister_q);
  const l1 = await ledger(mem.id);
  check(`Azubi monatlich: 1 Forderung über ${AZ} €`, l1.length === 1 && Number(l1[0].amount) === AZ, JSON.stringify(l1));
  const l2 = await ledger(mem2.id);
  check(`Meister vierteljährlich: Forderung über ${MQ} €`, l2.length === 1 && Number(l2[0].amount) === MQ, JSON.stringify(l2));
  const [pm] = await svc`select next_due_date::text as d from public.profiles where id = ${mem.id}`;
  check("Nächste Fälligkeit des Azubi liegt in der Zukunft", pm.d > today, pm.d);

  // --- Buchungslogik (wie die Server-Actions über die RPCs) ---
  const cashSum = async () => Number((await svc`select coalesce(sum(amount), 0) as s from public.cash_book`)[0].s);
  const cash0 = await cashSum();
  const bal = async (id) => Number((await svc`select coalesce(sum(amount), 0) as s from public.member_ledger where member_id = ${id}`)[0].s);
  let e = await tryErr(() => svc`select public.book_credit(p_member => ${mem2.id}, p_amount => 5, p_date => ${today}, p_note => 'Rechnung Milch', p_actor => ${kw.id})`);
  check("Gutschrift 5 €", !e, e?.message);
  e = await tryErr(() => svc`select public.book_credit(p_member => ${kw.id}, p_amount => 5, p_date => ${today}, p_note => 'Eigene Rechnung', p_actor => ${kw.id})`);
  check("Vier-Augen: Kassenwart kann sich nichts selbst gutschreiben", !!e, "kein Fehler");
  check(`Meister: ${MQ} − 5 offen`, (await bal(mem2.id)) === MQ - 5, await bal(mem2.id));
  e = await tryErr(() => svc`select public.confirm_payment(p_member => ${mem2.id}, p_amount => ${MQ - 5}, p_date => ${today}, p_note => null, p_actor => ${kw.id})`);
  check("Zahlung des Restbetrags bestätigt", !e, e?.message);
  check("Meister ausgeglichen", (await bal(mem2.id)) === 0);
  e = await tryErr(() => svc`select public.confirm_payment(p_member => ${kw.id}, p_amount => 10, p_date => ${today}, p_note => null, p_actor => ${kw.id})`);
  check("Vier-Augen: Kassenwart kann eigene Zahlung nicht bestätigen", !!e, "kein Fehler");
  e = await tryErr(() => svc`select public.book_cash(p_amount => -12.5, p_date => ${today}, p_note => 'Brötchen', p_actor => ${kw.id})`);
  check("Ausgabe 12,50 € gebucht", !e, e?.message);
  const cash = Math.round(((await cashSum()) - cash0) * 100) / 100;
  check("Kassenstand-Änderung = Zahlung − 12,50 (Gutschrift ohne Bargeld)", cash === MQ - 5 - 12.5, cash);
  e = await tryErr(() => svc`update public.member_ledger set amount = 1 where member_id = ${mem2.id}`);
  check("Buchungen unveränderlich (UPDATE verboten)", !!e);
  e = await tryErr(() => svc`delete from public.cash_book where amount <> 0`);
  check("Kassenbuch unveränderlich (DELETE verboten)", !!e);
  const pay = (await ledger(mem2.id)).find((x) => x.type === "zahlung");
  e = await tryErr(() => svc`select public.reverse_ledger(p_id => ${pay.id}, p_note => 'Tippfehler', p_actor => ${adm.id})`);
  check("Storno der Zahlung", !e, e?.message);
  e = await tryErr(() => svc`select public.reverse_ledger(p_id => ${pay.id}, p_note => 'nochmal', p_actor => ${adm.id})`);
  check("Doppelter Storno verhindert", !!e);
  check("Nach Storno wieder offen wie vorher", (await bal(mem2.id)) === MQ - 5, await bal(mem2.id));

  // --- RLS/Grants als Teammitglied ---
  const prof = await asUser(mem.id, (tx) => tx`select id from public.profiles`);
  check("Mitglied sieht nur das eigene Profil", prof.length === 1 && prof[0].id === mem.id, prof.length);
  const led = await asUser(mem.id, (tx) => tx`select member_id from public.member_ledger`);
  check("Mitglied sieht nur eigene Buchungen", led.length >= 1 && led.every((x) => x.member_id === mem.id));
  const cb = await asUser(mem.id, (tx) => tx`select id from public.cash_book`);
  check("Mitglied darf Kassenbuch nicht direkt lesen", cb.length === 0);
  e = await tryErr(() => asUser(mem.id, (tx) => tx`select * from public.app_users`));
  check("Mitglied kann Kontotabelle (Passwort-Hashes) nicht lesen", !!e);
  e = await tryErr(() => asUser(mem.id, (tx) => tx`select * from public.sessions`));
  check("Mitglied kann Sitzungen nicht lesen", !!e);
  for (const t of ["recovery_codes", "login_challenges", "audit_log", "password_resets", "login_attempts"]) {
    e = await tryErr(() => asUser(mem.id, (tx) => tx.unsafe(`select * from public.${t}`)));
    check(`Mitglied kann ${t} nicht lesen`, !!e);
  }
  await svc`insert into public.audit_log (actor_id, action) values (${adm.id}, 'e2e_test')`;
  e = await tryErr(() => svc`update public.audit_log set action = 'x' where action = 'e2e_test'`);
  check("Protokoll unveränderlich (UPDATE verboten)", !!e);
  e = await tryErr(() => svc`delete from public.audit_log where action = 'e2e_test'`);
  check("Protokoll unveränderlich (DELETE verboten)", !!e);
  const team = await asUser(mem.id, (tx) => tx`select * from public.team_list()`);
  check("team_list: alle aktiven Mitglieder, ohne Beträge", team.length >= 4 && Object.keys(team[0]).sort().join() === "email,first_name,gender,id,in_verzug,last_name,role", Object.keys(team[0] ?? {}).join());
  check("Verzug-Flag: Azubi (10 Tage überfällig) = true", team.find((t) => t.id === mem.id)?.in_verzug === true);
  check("Verzug-Flag: Meister (heute fällig, in Karenz) = false", team.find((t) => t.id === mem2.id)?.in_verzug === false);
  const [bl] = await asUser(mem.id, (tx) => tx`select public.cash_balance() as v`);
  check("cash_balance sichtbar", bl.v !== null);
  const ex = await asUser(mem.id, (tx) => tx`select * from public.expense_list()`);
  check("expense_list zeigt Ausgabe ohne Person", ex.some((x) => x.note === "Brötchen") && !("created_by" in (ex[0] ?? {})));
  e = await tryErr(() => asUser(mem.id, (tx) => tx`insert into public.member_ledger (member_id, type, amount, note) values (${mem.id}, 'gutschrift', -100, 'x')`));
  check("Mitglied kann nicht selbst buchen", !!e);
  e = await tryErr(() => asUser(mem.id, (tx) => tx`select public.confirm_payment(p_member => ${mem.id}, p_amount => 5, p_date => ${today}, p_note => null, p_actor => ${mem.id})`));
  check("Mitglied kann confirm_payment nicht aufrufen", !!e);
  e = await tryErr(() => asUser(mem.id, (tx) => tx`update public.profiles set role = 'admin' where id = ${mem.id}`));
  check("Mitglied kann sich nicht zum Admin machen", !!e);
  const anonTeam = await asUser("00000000-0000-0000-0000-000000000000", (tx) => tx`select * from public.team_list()`);
  check("Ohne Login: team_list leer", anonTeam.length === 0);

  // --- Anmeldung über die App ---
  const loginPage = await fetch(BASE + "/", { redirect: "manual" });
  check("Ohne Sitzung: Umleitung zur Anmeldung", loginPage.status === 307 && (loginPage.headers.get("location") ?? "").endsWith("/login"), loginPage.status);
  const evil = await fetch(BASE + "/login", { method: "POST", headers: { Origin: "https://evil.example" } });
  check("Fremde Herkunft bei POST -> 403", evil.status === 403, evil.status);
  const csp = (await fetch(BASE + "/login")).headers.get("content-security-policy") ?? "";
  check("CSP mit Nonce gesetzt", /script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/.test(csp), csp);
  const fake = await fetch(BASE + "/konto", { redirect: "manual", headers: { cookie: "tp_session=gefälscht" } });
  check("Gefälschtes Sitzungs-Cookie: keine Seite", fake.status !== 200 || !(await fake.text()).includes("Mein Konto"), fake.status);
} catch (err) {
  console.error("ABBRUCH", err);
  fails++;
} finally {
  await cleanup().catch((e) => console.error("Aufräumen fehlgeschlagen:", e.message));
  await svc.end();
}
console.log(fails === 0 ? "\nALLES BESTANDEN" : `\n${fails} FEHLER`);
process.exit(fails ? 1 : 0);
