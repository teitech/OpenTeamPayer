"use server";

import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

/**
 * Merkt sich, dass das Konfetti für Zahlungen bis `upTo` gezeigt wurde (nur für das eigene Konto).
 * `upTo` wird als Text unverändert an die Datenbank gegeben: Ein Umweg über Date würde die
 * Mikrosekunden abschneiden, und die letzte Zahlung würde bei jedem Besuch wieder als neu gelten.
 */
export async function markCelebrated(upTo: string): Promise<void> {
  const me = await requireUser();
  if (!TIMESTAMP.test(upTo)) return;
  const t = Date.parse(upTo);
  if (Number.isNaN(t) || t > Date.now() + 5 * 60_000) return; // nie weit in die Zukunft
  await createAdminClient().from("profiles").update({ last_celebrated_at: upTo }).eq("id", me.id).lt("last_celebrated_at", upTo);
}
