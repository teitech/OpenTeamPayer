import "server-only";
import { headers } from "next/headers";
import { sql } from "./db";
import { clientIp } from "./throttle";

/** Aktionen im Protokoll (Anzeige-Texte in src/app/(app)/protokoll/page.tsx). */
export type AuditAction =
  | "mitglied_angelegt"
  | "mitglied_geaendert"
  | "rolle_geaendert"
  | "mitglied_deaktiviert"
  | "mitglied_geloescht"
  | "mitglied_anonymisiert"
  | "passwort_zurueckgesetzt"
  | "passwort_geaendert"
  | "email_geaendert"
  | "zwei_faktor_an"
  | "zwei_faktor_aus"
  | "zwei_faktor_zurueckgesetzt"
  | "wiederherstellungscodes_neu"
  | "storno"
  | "einstellungen_geaendert"
  | "rundmail_gesendet";

/** Schreibt einen Protokolleintrag. Fehler hier dürfen die eigentliche Aktion nicht abbrechen. */
export async function audit(actorId: string | null, action: AuditAction, targetId?: string | null, details?: Record<string, unknown>) {
  try {
    let ip: string | null = null;
    try {
      ip = clientIp((await headers()).get("x-forwarded-for"));
    } catch {
      // außerhalb eines Requests (z. B. Skript)
    }
    await sql()`insert into public.audit_log (actor_id, action, target_id, details, ip)
      values (${actorId}, ${action}, ${targetId ?? null}, ${details ? sql().json(details as never) : null}, ${ip})`;
  } catch (e) {
    console.error("[audit] konnte nicht schreiben:", (e as Error).message);
  }
}
