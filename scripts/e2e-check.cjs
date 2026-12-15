// E2E-Prüfung gegen teampayer-dev: Rechte (RLS), Buchungslogik, Cron. Legt Testkonten an.
const { createClient } = require("@supabase/supabase-js");
const { randomInt } = require("crypto");
const fs = require("fs");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const PW = Array.from({ length: 16 }, () => A[randomInt(A.length)]).join("") + "7";
const svc = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const client = () => createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
let fails = 0;
const check = (name, ok, extra = "") => { console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : " " + extra)); if (!ok) fails++; };
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

(async () => {
  const { data: models } = await svc.from("payment_models").select("id,name");
  const m = Object.fromEntries(models.map((x) => [x.name, x.id]));
  const stamp = Date.now().toString(36);
  const mk = async (tag, role, model, schedule, next) => {
    const email = `test-${tag}-${stamp}@teampayer.test`;
    const { data, error } = await svc.auth.admin.createUser({ email, password: PW, email_confirm: true });
    if (error) throw error;
    const { error: pe } = await svc.from("profiles").insert({
      id: data.user.id, first_name: tag, last_name: "Test", email, gender: "d", role,
      payment_model_id: m[model], schedule, next_due_date: next, due_day: next ? Number(next.slice(8)) : null,
      must_change_password: false,
    });
    if (pe) throw pe;
    return { id: data.user.id, email };
  };
  const adm = await mk("Admin", "admin", "Meister", "pausiert", null);
  const kw = await mk("Kasse", "kassenwart", "Meister", "pausiert", null);
  const mem = await mk("Mitglied", "mitglied", "Azubi", "monatlich", daysAgo(10));
  const mem2 = await mk("Zweit", "mitglied", "Meister", "vierteljaehrlich", today);
  fs.writeFileSync(__dirname + "/test-accounts.json", JSON.stringify({ PW, adm, kw, mem, mem2 }));

  // --- Cron ---
  const cron = await fetch("http://localhost:3000/api/cron/daily", { headers: { Authorization: "Bearer " + process.env.CRON_SECRET } });
  const cj = await cron.json();
  check("Cron: Status 200", cron.status === 200, JSON.stringify(cj));
  console.log("  Cron-Ergebnis:", JSON.stringify(cj));
  const bad = await fetch("http://localhost:3000/api/cron/daily", { headers: { Authorization: "Bearer falsch" } });
  check("Cron: falsches Secret -> 401", bad.status === 401);
  const cj2 = await (await fetch("http://localhost:3000/api/cron/daily", { headers: { Authorization: "Bearer " + process.env.CRON_SECRET } })).json();
  check("Cron: zweiter Lauf idempotent (0 neue Forderungen/Mails)", cj2.claims === 0 && cj2.dueMails === 0 && cj2.reminders === 0 && cj2.staffMails === 0, JSON.stringify(cj2));

  const ledger = async (id) => (await svc.from("member_ledger").select("*").eq("member_id", id)).data;
  const l1 = await ledger(mem.id);
  check("Azubi monatlich: 1 Forderung über 20 €", l1.length === 1 && Number(l1[0].amount) === 20, JSON.stringify(l1));
  const l2 = await ledger(mem2.id);
  check("Meister vierteljährlich: Forderung über 75 €", l2.length === 1 && Number(l2[0].amount) === 75, JSON.stringify(l2));
  const { data: pm } = await svc.from("profiles").select("next_due_date").eq("id", mem.id).single();
  check("Nächste Fälligkeit des Azubi liegt in der Zukunft", pm.next_due_date > today, pm.next_due_date);

  // --- Buchungslogik (als Staff über RPC) ---
  const cashSum = async () => (await svc.from("cash_book").select("amount")).data.reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100;
  const cash0 = await cashSum();
  const rpc = (fn, args) => svc.rpc(fn, args);
  let r = await rpc("book_credit", { p_member: mem2.id, p_amount: 5, p_date: today, p_note: "Rechnung Milch", p_actor: kw.id });
  check("Gutschrift 5 €", !r.error, r.error?.message);
  const bal = async (id) => (await ledger(id)).reduce((s, e) => s + Math.round(Number(e.amount) * 100), 0) / 100;
  check("Meister: 75 − 5 = 70 offen", (await bal(mem2.id)) === 70, await bal(mem2.id));
  r = await rpc("confirm_payment", { p_member: mem2.id, p_amount: 70, p_date: today, p_note: null, p_actor: kw.id });
  check("Zahlung 70 € bestätigt", !r.error, r.error?.message);
  check("Meister ausgeglichen", (await bal(mem2.id)) === 0);
  r = await rpc("confirm_payment", { p_member: kw.id, p_amount: 10, p_date: today, p_note: null, p_actor: kw.id });
  check("Vier-Augen: Kassenwart kann eigene Zahlung nicht bestätigen", !!r.error, "kein Fehler");
  r = await rpc("book_cash", { p_amount: -12.5, p_date: today, p_note: "Brötchen", p_actor: kw.id });
  check("Ausgabe 12,50 € gebucht", !r.error, r.error?.message);
  const cash = (await cashSum()) - cash0;
  check("Kassenstand-Änderung = 70 − 5 − 12,5 = 52,5", cash === 52.5, cash);
  const up = await svc.from("member_ledger").update({ amount: 1 }).eq("member_id", mem2.id);
  check("Buchungen unveränderlich (UPDATE verboten)", !!up.error);
  const dl = await svc.from("cash_book").delete().neq("amount", 0);
  check("Kassenbuch unveränderlich (DELETE verboten)", !!dl.error);
  const pay = (await ledger(mem2.id)).find((e) => e.type === "zahlung");
  r = await rpc("reverse_ledger", { p_id: pay.id, p_note: "Tippfehler", p_actor: adm.id });
  check("Storno der Zahlung", !r.error, r.error?.message);
  r = await rpc("reverse_ledger", { p_id: pay.id, p_note: "nochmal", p_actor: adm.id });
  check("Doppelter Storno verhindert", !!r.error);
  check("Nach Storno wieder 70 offen", (await bal(mem2.id)) === 70, await bal(mem2.id));

  // --- RLS als Teammitglied ---
  const c = client();
  const si = await c.auth.signInWithPassword({ email: mem.email, password: PW });
  check("Login Teammitglied", !si.error, si.error?.message);
  const prof = await c.from("profiles").select("id");
  check("Mitglied sieht nur das eigene Profil", prof.data?.length === 1 && prof.data[0].id === mem.id, JSON.stringify(prof.data?.length));
  const led = await c.from("member_ledger").select("member_id");
  check("Mitglied sieht nur eigene Buchungen", led.data?.length >= 1 && led.data.every((e) => e.member_id === mem.id));
  const cb = await c.from("cash_book").select("id");
  check("Mitglied darf Kassenbuch nicht direkt lesen", (cb.data?.length ?? 0) === 0);
  const team = await c.rpc("team_list");
  check("team_list: alle aktiven Mitglieder, nur Namen/E-Mail/Rolle/Verzug", team.data?.length >= 4 && !("amount" in (team.data[0] ?? {})) && Object.keys(team.data[0]).sort().join() === "email,first_name,gender,id,in_verzug,last_name,role", JSON.stringify(Object.keys(team.data?.[0] ?? {})));
  const me = team.data.find((t) => t.id === mem.id);
  const other = team.data.find((t) => t.id === mem2.id);
  check("Verzug-Flag: Azubi (10 Tage überfällig) = true", me?.in_verzug === true);
  check("Verzug-Flag: Meister (heute fällig, in Karenz) = false", other?.in_verzug === false);
  const bl = await c.rpc("cash_balance");
  check("cash_balance sichtbar (Zahl)", typeof bl.data === "number" || typeof bl.data === "string", JSON.stringify(bl.error));
  const ex = await c.rpc("expense_list");
  check("expense_list zeigt Ausgabe ohne Person", ex.data?.some((x) => x.note === "Brötchen") && !("created_by" in (ex.data[0] ?? {})));
  const ins = await c.from("member_ledger").insert({ member_id: mem.id, type: "gutschrift", amount: -100, note: "x" });
  check("Mitglied kann nicht selbst buchen", !!ins.error);
  const rp = await c.rpc("confirm_payment", { p_member: mem.id, p_amount: 5, p_date: today, p_note: null, p_actor: mem.id });
  check("Mitglied kann confirm_payment nicht aufrufen", !!rp.error);
  const upd = await c.from("profiles").update({ role: "admin" }).eq("id", mem.id).select();
  check("Mitglied kann sich nicht zum Admin machen", !!upd.error || (upd.data?.length ?? 0) === 0);
  const anon = client();
  const at = await anon.rpc("team_list");
  check("Ohne Login: team_list nicht erreichbar", !!at.error || (at.data?.length ?? 0) === 0);

  // --- Mindestens ein Admin ---
  console.log(fails === 0 ? "\nALLES BESTANDEN" : `\n${fails} FEHLER`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("ABBRUCH", e); process.exit(2); });
