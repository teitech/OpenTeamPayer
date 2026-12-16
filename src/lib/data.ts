import "server-only";
import { cache } from "react";
import { toSettings } from "./settings";
import { createAdminClient } from "./db";
import type { EntryRow } from "@/components/EntryTable";
import { balance, type LedgerEntry } from "./ledger";

type Reader = { from: ReturnType<typeof createAdminClient>["from"] };

export async function loadEntries(client: Reader, memberId: string): Promise<EntryRow[]> {
  const { data } = await client
    .from("member_ledger")
    .select("id, type, amount, booking_date, due_date, note, confirmed_by, confirmed_at, reverses_id, created_by, created_at")
    .eq("member_id", memberId)
    .order("booking_date", { ascending: false })
    .order("created_at", { ascending: false });
  return ((data ?? []) as EntryRow[]).map((e) => ({ ...e, amount: Number(e.amount) }));
}

/** Einstellungen der Installation (einmal pro Request gelesen). */
export const getSettings = cache(async () => {
  const { data } = await createAdminClient().from("app_settings").select("*").maybeSingle();
  return toSettings(data);
});

/** Namen der Bestätiger und Bucher (nur Anzeigename, serverseitig geholt). */
export async function loadNames(entries: EntryRow[]): Promise<Record<string, string>> {
  const ids = [...new Set(entries.flatMap((e) => [e.confirmed_by, e.created_by]).filter(Boolean))] as string[];
  if (ids.length === 0) return {};
  const { data } = await createAdminClient().from("profiles").select("id, first_name, last_name").in("id", ids);
  return Object.fromEntries((data ?? []).map((p) => [p.id, `${p.first_name} ${p.last_name}`]));
}

/**
 * Neue bestätigte Zahlungen des Mitglieds seit dem letzten Konfetti (stornierte zählen nicht).
 * `upTo` ist der Zeitpunkt der jüngsten betrachteten Bestätigung, damit nichts übersprungen wird.
 */
export async function loadCelebration(
  client: Reader,
  me: { id: string; last_celebrated_at?: string | null },
): Promise<{ total: number; count: number; upTo: string } | null> {
  if (!me.last_celebrated_at) return null;
  const { data } = await client
    .from("member_ledger")
    .select("id, amount, confirmed_at")
    .eq("member_id", me.id)
    .eq("type", "zahlung")
    .gt("confirmed_at", me.last_celebrated_at);
  if (!data?.length) return null;
  const { data: rev } = await client
    .from("member_ledger")
    .select("reverses_id")
    .eq("type", "storno")
    .in("reverses_id", data.map((d) => d.id));
  const reversed = new Set((rev ?? []).map((r) => r.reverses_id));
  const upTo = data.map((d) => d.confirmed_at as string).sort().at(-1)!;
  const live = data.filter((d) => !reversed.has(d.id));
  if (live.length === 0) return null;
  const cents = live.reduce((s, d) => s + Math.round(-Number(d.amount) * 100), 0);
  return { total: cents / 100, count: live.length, upTo };
}

export const openBalance = (entries: EntryRow[]) => balance(entries as unknown as LedgerEntry[]);
