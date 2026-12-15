import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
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
};

export const getProfile = cache(async function getProfile(): Promise<Profile | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const { data } = await createAdminClient().from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!data || !data.active) return null;
  return data as Profile;
});

export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.must_change_password && !opts.allowPasswordChange) redirect("/passwort-aendern");
  return profile;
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
