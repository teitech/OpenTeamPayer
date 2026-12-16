import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getSettings } from "./data";
import type { Feature } from "./settings";
import { createAdminClient } from "./db";
import { getSessionUserId } from "./session";
import type { Gender } from "./mail";
import type { Schedule } from "./schedule";

export type Role = "admin" | "kassenwart" | "mitglied";

export type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  gender: Gender;
  role: Role;
  payment_model_id: string;
  schedule: Schedule;
  next_due_date: string | null;
  due_day: number | null;
  must_change_password: boolean;
  active: boolean;
  /** Bis wohin Konfetti für bestätigte Zahlungen schon gezeigt wurde (fehlt, falls die Spalte noch nicht existiert). */
  last_celebrated_at?: string | null;
  /** Erinnerungsmail zu Terminen ohne Antwort (Standard: an). */
  event_reminders?: boolean;
  /** Seit wann die Zwei-Faktor-Anmeldung aktiv ist (null = aus). */
  totp_enabled_at: string | null;
};

export const getProfile = cache(async function getProfile(): Promise<Profile | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const db = createAdminClient();
  const { data } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!data || !data.active) return null;
  const { data: u } = await db.from("app_users").select("totp_enabled_at").eq("id", userId).maybeSingle();
  return { ...data, totp_enabled_at: u?.totp_enabled_at ?? null } as Profile;
});

/** Muss diese Person erst die Zwei-Faktor-Anmeldung einrichten? (Pflicht für Admin/Kassenwart, abschaltbar) */
export async function needsTwoFactorSetup(p: Profile): Promise<boolean> {
  if (p.role === "mitglied" || p.totp_enabled_at) return false;
  const { data } = await createAdminClient().from("app_settings").select("require_staff_2fa").maybeSingle();
  return data?.require_staff_2fa !== false;
}

export async function requireUser(opts: { allowPasswordChange?: boolean; allowTwoFactorSetup?: boolean } = {}): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.must_change_password && !opts.allowPasswordChange) redirect("/passwort-aendern");
  if (!opts.allowTwoFactorSetup && !opts.allowPasswordChange && (await needsTwoFactorSetup(profile))) redirect("/zwei-faktor");
  return profile;
}

/** Seiten eines ausgeschalteten Moduls gibt es nicht (404). */
export async function requireFeature(name: Feature): Promise<void> {
  if (!(await getSettings()).features[name]) notFound();
}

export async function requireStaff(): Promise<Profile> {
  const p = await requireUser();
  if (p.role === "mitglied") redirect("/");
  return p;
}

export async function requireAdmin(): Promise<Profile> {
  const p = await requireUser();
  if (p.role !== "admin") redirect("/");
  return p;
}
