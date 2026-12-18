"use server";

import { audit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { isIsoDate, parseAmount } from "@/lib/money";
import { todayBerlin } from "@/lib/schedule";
import { formatEuro, sendMail, greeting } from "@/lib/mail";
import { getSettings } from "@/lib/data";
import { DISABLED_MESSAGE } from "@/lib/settings";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function readBooking(f: FormData, requireNote: boolean) {
  const amount = parseAmount(f.get("amount"));
  const date = str(f, "date") || todayBerlin();
  const note = str(f, "note");
  if (amount === null || amount <= 0) return { error: "Bitte einen positiven Betrag angeben." } as const;
  if (!isIsoDate(date)) return { error: "Ungültiges Datum." } as const;
  if (requireNote && !note) return { error: "Bitte eine Bemerkung angeben." } as const;
  return { amount, date, note } as const;
}

function refresh(memberId?: string) {
  revalidatePath("/");
  revalidatePath("/kasse");
  revalidatePath("/mitglieder");
  if (memberId) revalidatePath(`/mitglieder/${memberId}`);
}

export async function confirmPayment(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const memberId = str(f, "member_id");
  const b = readBooking(f, false);
  if ("error" in b) return b;
  if (memberId === actor.id) return { error: "Eigene Zahlungen darf eine andere Person (Admin/Kassenwart) bestätigen." };

  const admin = createAdminClient();
  const { error } = await admin.rpc("confirm_payment", {
    p_member: memberId, p_amount: b.amount, p_date: b.date, p_note: b.note, p_actor: actor.id,
  });
  if (error) return { error: error.message };

  const { data: m } = await admin.from("profiles").select("email, gender, first_name").eq("id", memberId).maybeSingle();
  if (m) {
    sendMail(m.email, "OpenTeamPayer: Zahlung bestätigt", [
      greeting(m.gender, m.first_name), "",
      `deine Zahlung über ${formatEuro(b.amount)} vom ${b.date.split("-").reverse().join(".")} wurde von ${actor.first_name} ${actor.last_name} bestätigt. Danke!`,
    ]).catch(() => {});
  }
  refresh(memberId);
  return { ok: `Zahlung über ${formatEuro(b.amount)} bestätigt.` };
}

export async function bookCredit(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const memberId = str(f, "member_id");
  const b = readBooking(f, true);
  if ("error" in b) return b;
  const refund = !!f.get("refund");
  if (refund && memberId === actor.id) return { error: "Eine Erstattung an dich selbst bucht eine andere Person (Admin/Kassenwart)." };
  const admin = createAdminClient();
  const { error } = await admin.rpc(refund ? "book_credit_refund" : "book_credit", {
    p_member: memberId, p_amount: b.amount, p_date: b.date, p_note: b.note, p_actor: actor.id,
  });
  if (error) return { error: error.message };
  if (refund && f.get("notify")) {
    const { data: m } = await admin.from("profiles").select("email, gender, first_name").eq("id", memberId).maybeSingle();
    if (m) {
      sendMail(m.email, "OpenTeamPayer: Auszahlung", [
        greeting(m.gender, m.first_name), "",
        `dir wurden ${formatEuro(b.amount)} aus der Teamkasse erstattet (${b.date.split("-").reverse().join(".")}, gebucht von ${actor.first_name} ${actor.last_name}).`,
        `Bemerkung: ${b.note}`,
      ]).catch(() => {});
    }
  }
  refresh(memberId);
  return { ok: refund ? `${formatEuro(b.amount)} gutgeschrieben und bar erstattet (Kasse einmal belastet).` : `${formatEuro(b.amount)} gutgeschrieben (Kassenstand unverändert).` };
}

export async function bookCharge(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const memberId = str(f, "member_id");
  const b = readBooking(f, true);
  if ("error" in b) return b;
  const { error } = await createAdminClient().rpc("book_charge", {
    p_member: memberId, p_amount: b.amount, p_date: b.date, p_note: b.note, p_actor: actor.id,
  });
  if (error) return { error: error.message };
  refresh(memberId);
  return { ok: `${formatEuro(b.amount)} belastet.` };
}

/** Auszahlung von Guthaben, oder Vorschuss/Leihe über das Guthaben hinaus: Konto belasten und Kasse in einem Schritt (atomar in der Datenbank). */
export async function bookPayout(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  if (!(await getSettings()).features.payout) return { error: DISABLED_MESSAGE };
  const memberId = str(f, "member_id");
  const b = readBooking(f, true);
  if ("error" in b) return b;
  if (memberId === actor.id) return { error: "Eine Auszahlung an dich selbst bucht eine andere Person (Admin/Kassenwart)." };
  const advance = !!f.get("advance");
  const due = str(f, "due");
  if (advance && !isIsoDate(due)) return { error: "Bitte ein Rückzahlungsdatum für den Vorschuss angeben." };
  const admin = createAdminClient();
  const { error } = advance
    ? await admin.rpc("book_advance", { p_member: memberId, p_amount: b.amount, p_date: b.date, p_note: b.note, p_due: due, p_actor: actor.id })
    : await admin.rpc("book_payout", { p_member: memberId, p_amount: b.amount, p_date: b.date, p_note: b.note, p_actor: actor.id });
  if (error) return { error: error.message.replace(/(\d)\.(\d{2}) €/, "$1,$2 €") };

  if (f.get("notify")) {
    const { data: m } = await admin.from("profiles").select("email, gender, first_name").eq("id", memberId).maybeSingle();
    if (m) {
      const day = (d: string) => d.split("-").reverse().join(".");
      sendMail(m.email, advance ? "OpenTeamPayer: Vorschuss" : "OpenTeamPayer: Auszahlung", [
        greeting(m.gender, m.first_name), "",
        advance
          ? `dir wurden ${formatEuro(b.amount)} als Vorschuss aus der Teamkasse ausgezahlt (${day(b.date)}, gebucht von ${actor.first_name} ${actor.last_name}).`
          : `dir wurden ${formatEuro(b.amount)} aus der Teamkasse ausgezahlt (${day(b.date)}, gebucht von ${actor.first_name} ${actor.last_name}).`,
        `Bemerkung: ${b.note}`,
        ...(advance ? ["", `Bitte zahle den Betrag bis zum ${day(due)} bar an den Kassenwart zurück.`] : []),
      ]).catch(() => {});
    }
  }
  refresh(memberId);
  return { ok: advance ? `${formatEuro(b.amount)} als Vorschuss ausgezahlt (Rückzahlung bis ${due.split("-").reverse().join(".")}).` : `${formatEuro(b.amount)} ausgezahlt (Konto belastet und Kasse gebucht).` };
}

export async function reverseEntry(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const id = str(f, "id");
  const note = str(f, "note");
  if (!note) return { error: "Bitte eine Begründung für den Storno angeben." };
  const admin = createAdminClient();
  const { data: entry } = await admin.from("member_ledger").select("member_id, type, confirmed_by").eq("id", id).maybeSingle();
  if (!entry) return { error: "Buchung nicht gefunden." };
  if (entry.member_id === actor.id) return { error: "Eigene Buchungen darf eine andere Person stornieren." };
  const { error } = await admin.rpc("reverse_ledger", { p_id: id, p_note: note, p_actor: actor.id });
  if (error) return { error: error.message.includes("duplicate") ? "Diese Buchung wurde bereits storniert." : error.message };
  await audit(actor.id, "storno", entry.member_id, { buchung: id, typ: entry.type, grund: note.slice(0, 200) });
  refresh(entry.member_id);
  return { ok: "Storniert." };
}

/** Kassenbuch: Einzahlung/Auszahlung ohne Mitglied (z. B. Einkauf Frühstück). */
export async function bookCash(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const b = readBooking(f, true);
  if ("error" in b) return b;
  const sign = str(f, "direction") === "ein" ? 1 : -1;
  const { error } = await createAdminClient().rpc("book_cash", {
    p_amount: sign * b.amount, p_date: b.date, p_note: b.note, p_actor: actor.id,
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: sign > 0 ? "Einzahlung gebucht." : "Ausgabe gebucht." };
}
