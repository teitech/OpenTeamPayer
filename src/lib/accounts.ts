import "server-only";
import { sql } from "./db";
import { destroyAllSessions, hashPassword, revokePendingAccess } from "./session";

/** Konto anlegen. Liefert die neue ID oder "exists", wenn die Adresse schon vergeben ist. */
export async function createAccount(email: string, password: string): Promise<string | "exists"> {
  const hash = await hashPassword(password);
  const rows = await sql()`insert into public.app_users (email, password_hash) values (${email}, ${hash})
    on conflict ((lower(email))) do nothing returning id`;
  return rows[0]?.id ?? "exists";
}

export async function deleteAccount(id: string): Promise<void> {
  await sql()`delete from public.app_users where id = ${id}`;
}

/** E-Mail in Konto und Profil ändern. Liefert "exists", wenn die Adresse schon vergeben ist. */
export async function setAccountEmail(id: string, email: string): Promise<"ok" | "exists"> {
  try {
    await sql().begin(async (tx) => {
      await tx`update public.app_users set email = ${email} where id = ${id}`;
      await tx`update public.profiles set email = ${email} where id = ${id}`;
    });
    // Links an die alte Adresse dürfen nicht weiter funktionieren
    await revokePendingAccess(id);
    return "ok";
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return "exists";
    throw e;
  }
}

/** Neues (vorläufiges) Passwort setzen, ohne Sitzungs-Cookie anzufassen; alle Sitzungen enden. */
export async function setAccountPassword(id: string, password: string): Promise<void> {
  const hash = await hashPassword(password);
  await sql()`update public.app_users set password_hash = ${hash}, password_changed_at = now() where id = ${id}`;
  await destroyAllSessions(id);
  await revokePendingAccess(id);
}

/** Anmeldung dauerhaft sperren (deaktivierte Mitglieder) und alle Sitzungen beenden. */
export async function banAccount(id: string): Promise<void> {
  await sql()`update public.app_users set banned_until = 'infinity' where id = ${id}`;
  await destroyAllSessions(id);
  await revokePendingAccess(id);
}
