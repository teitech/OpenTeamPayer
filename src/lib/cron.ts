import "server-only";
import { createAdminClient } from "./db";
import { addDays, addMonths, priceFor, INTERVAL_MONTHS, type Schedule } from "./schedule";
import { balance, isOverdue, type LedgerEntry } from "./ledger";
import { formatEuro, greeting, sendMail, type Gender } from "./mail";
import { fmtDate } from "./format";
import { archivePast, fillSeries } from "./events";
import { fmtEventDate, fmtTime } from "./eventtime";
import { getSettings } from "./data";

type Result = { claims: number; dueMails: number; reminders: number; staffMails: number; eventsCreated: number; eventsArchived: number; eventReminders: number; errors: string[] };

/** Täglicher Lauf: Forderungen erzeugen, Fälligkeits- und Verzugs-Mails. Idempotent pro Tag. */
export async function runDaily(today: string): Promise<Result> {
  const admin = createAdminClient();
  const res: Result = { claims: 0, dueMails: 0, reminders: 0, staffMails: 0, eventsCreated: 0, eventsArchived: 0, eventReminders: 0, errors: [] };

  const [{ data: settings }, { data: models }, { data: profiles }] = await Promise.all([
    admin.from("app_settings").select("grace_days").single(),
    admin.from("payment_models").select("id, monthly_amount, price_quarterly, price_half_yearly, price_yearly"),
    admin.from("profiles").select("id, first_name, last_name, email, gender, role, schedule, next_due_date, due_day, payment_model_id").eq("active", true),
  ]);
  const grace = settings?.grace_days ?? 7;
  const modelById = new Map((models ?? []).map((m) => [m.id, m]));
  const all = profiles ?? [];
  const staffEmails = all.filter((p) => p.role !== "mitglied").map((p) => p.email);

  // 1) Wiederkehrende Forderungen bis heute erzeugen
  for (const p of all) {
    const months = INTERVAL_MONTHS[p.schedule as Schedule];
    if (!months || !p.next_due_date) continue;
    let next: string = p.next_due_date;
    let guard = 0;
    while (next <= today && guard++ < 24) {
      const model = modelById.get(p.payment_model_id);
      const amount = model ? priceFor(model, p.schedule as Schedule) : 0;
      if (amount > 0) {
        const { error } = await admin.from("member_ledger").insert({
          member_id: p.id, type: "forderung", amount, due_date: next, booking_date: next,
          note: `Beitrag (${p.schedule})`,
        });
        if (!error) res.claims++;
        else if (error.code !== "23505") res.errors.push(`Forderung ${p.email}: ${error.message}`);
      }
      next = addMonths(next, months, p.due_day ?? undefined);
    }
    if (next !== p.next_due_date) await admin.from("profiles").update({ next_due_date: next }).eq("id", p.id);
  }

  // Konten laden
  const { data: ledger } = await admin.from("member_ledger").select("id, member_id, type, amount, due_date, reverses_id");
  const byMember = new Map<string, LedgerEntry[]>();
  for (const e of ledger ?? []) {
    const arr = byMember.get(e.member_id) ?? [];
    arr.push({ ...e, amount: Number(e.amount) } as LedgerEntry);
    byMember.set(e.member_id, arr);
  }
  const byId = new Map(all.map((p) => [p.id, p]));
  const dueToday: string[] = [];

  // 2) Fälligkeits-Mails für heute fällige, nicht stornierte Forderungen
  const reversed = new Set((ledger ?? []).filter((e) => e.type === "storno" && e.reverses_id).map((e) => e.reverses_id));
  for (const e of ledger ?? []) {
    if (e.type !== "forderung" || e.due_date !== today || reversed.has(e.id)) continue;
    const p = byId.get(e.member_id);
    if (!p || p.schedule === "pausiert") continue;
    const { error: nErr } = await admin.from("notifications").insert({ kind: "due", member_id: p.id, ledger_id: e.id, sent_on: today });
    if (nErr) continue; // bereits benachrichtigt
    const open = balance(byMember.get(p.id) ?? []);
    try {
      if (open > 0) {
        await sendMail(p.email, "OpenTeamPayer: Zahlung fällig", [
          greeting(p.gender as Gender, p.first_name), "",
          `heute ist deine Einzahlung in die Teamkasse fällig: ${formatEuro(Math.min(open, Number(e.amount)))}.`,
          `Aktuell offen auf deinem Konto: ${formatEuro(open)}. Bitte zahle bar an den Kassenwart.`,
        ]);
        res.dueMails++;
        dueToday.push(`${p.first_name} ${p.last_name}: ${formatEuro(open)} offen`);
      }
    } catch (err) {
      await admin.from("notifications").delete().eq("ledger_id", e.id).eq("kind", "due");
      res.errors.push(`Mail ${p.email}: ${(err as Error).message}`);
    }
  }

  // 3) Verzug: wöchentliche Erinnerung ans Mitglied
  const overdueToday: string[] = [];
  const sinceIso = addDays(today, -6);
  for (const p of all) {
    if (p.schedule === "pausiert") continue;
    const entries = byMember.get(p.id) ?? [];
    if (!isOverdue(entries, grace, today)) continue;
    const { data: recent } = await admin.from("notifications").select("id").eq("member_id", p.id).eq("kind", "reminder").gte("sent_on", sinceIso).limit(1);
    if (recent?.length) continue;
    const open = balance(entries);
    if (open <= 0) continue;
    const { error: nErr } = await admin.from("notifications").insert({ kind: "reminder", member_id: p.id, sent_on: today });
    if (nErr) continue;
    try {
      await sendMail(p.email, "OpenTeamPayer: Erinnerung an deine Zahlung", [
        greeting(p.gender as Gender, p.first_name), "",
        `deine Einzahlung in die Teamkasse ist überfällig. Offen: ${formatEuro(open)}.`,
        "Bitte zahle bei nächster Gelegenheit bar an den Kassenwart.",
      ]);
      res.reminders++;
      overdueToday.push(`${p.first_name} ${p.last_name}: ${formatEuro(open)} seit ${fmtDate(entries.filter((x) => x.type === "forderung" && x.due_date).map((x) => x.due_date!).sort()[0])}`);
    } catch (err) {
      await admin.from("notifications").delete().eq("member_id", p.id).eq("kind", "reminder").eq("sent_on", today);
      res.errors.push(`Erinnerung ${p.email}: ${(err as Error).message}`);
    }
  }

  // 4) Eine Übersicht pro Tag an Admin und Kassenwart
  if ((dueToday.length || overdueToday.length) && staffEmails.length) {
    const { error: nErr } = await admin.from("notifications").insert({ kind: "staff_summary", sent_on: today });
    if (!nErr) {
      try {
        await sendMail(staffEmails, `OpenTeamPayer: Übersicht ${fmtDate(today)}`, [
          ...(dueToday.length ? ["Heute fällig:", ...dueToday.map((l) => `• ${l}`), ""] : []),
          ...(overdueToday.length ? ["Im Verzug (heute erinnert):", ...overdueToday.map((l) => `• ${l}`)] : []),
        ]);
        res.staffMails++;
      } catch (err) {
        await admin.from("notifications").delete().eq("kind", "staff_summary").eq("sent_on", today);
        res.errors.push(`Übersicht: ${(err as Error).message}`);
      }
    }
  }

  // 5) Termine: Serien auffüllen, vergangene aufräumen, Erinnerung am Tag vorher an Mitglieder ohne Antwort
  if (!(await getSettings()).features.events) return res;
  try {
    res.eventsArchived = await archivePast(admin, today);
    res.eventsCreated = await fillSeries(admin, today);
    await remindEvents(admin, all, addDays(today, 1), res);
  } catch (err) {
    res.errors.push(`Termine: ${(err as Error).message}`);
  }
  return res;
}

async function remindEvents(
  admin: ReturnType<typeof createAdminClient>,
  members: { id: string; first_name: string; email: string; gender: string }[],
  tomorrow: string,
  res: Result,
) {
  const { data: events } = await admin.from("events").select("id, title, event_date, event_time, note").eq("event_date", tomorrow).eq("cancelled", false);
  if (!events?.length) return;
  const { data: optOut } = await admin.from("profiles").select("id").eq("event_reminders", false);
  const skip = new Set((optOut ?? []).map((p) => p.id));
  const url = `${process.env.APP_URL ?? ""}/termine`;
  for (const ev of events) {
    const { count: buyerCount } = await admin.from("event_buyers").select("member_id", { count: "exact", head: true }).eq("event_id", ev.id);
    const { data: answered } = await admin.from("event_responses").select("member_id").eq("event_id", ev.id);
    const done = new Set((answered ?? []).map((r) => r.member_id));
    for (const m of members) {
      if (done.has(m.id) || skip.has(m.id)) continue;
      const { error: nErr } = await admin.from("event_reminders").insert({ event_id: ev.id, member_id: m.id });
      if (nErr) continue; // bereits erinnert
      try {
        await sendMail(m.email, `OpenTeamPayer: Bitte antworten – ${ev.title} am ${fmtDate(ev.event_date)}`, [
          greeting(m.gender as Gender, m.first_name), "",
          `morgen ist ${ev.title} (${fmtEventDate(ev.event_date)}, ${fmtTime(ev.event_time)} Uhr). Du hast noch nicht geantwortet, ob du dabei bist.`,
          ...(buyerCount ? [] : ["Hinweis: Für diesen Termin hat sich noch niemand als Einkäufer eingetragen. Kannst du einkaufen? Du kannst dich bei dem Termin eintragen.", ""]),
          "Bitte melde dich an oder ab, damit die Einkäufer die Menge kennen:",
          url,
          "",
          "Du kannst diese Erinnerung unter „Mein Konto“ abschalten.",
        ]);
        res.eventReminders++;
      } catch (err) {
        await admin.from("event_reminders").delete().eq("event_id", ev.id).eq("member_id", m.id);
        res.errors.push(`Termin-Erinnerung ${m.email}: ${(err as Error).message}`);
      }
    }
  }
}
