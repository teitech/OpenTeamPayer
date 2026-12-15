"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateNewPassword } from "@/lib/password";

export type FormState = { error?: string; ok?: string } | undefined;

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Bitte E-Mail und Passwort eingeben." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "E-Mail oder Passwort ist falsch." };

  const admin = createAdminClient();
  const { data: p } = await admin
    .from("profiles")
    .select("active, must_change_password, temp_password_expires_at")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!p || !p.active) {
    await supabase.auth.signOut();
    return { error: "Dieses Konto ist nicht aktiv." };
  }
  if (p.must_change_password && p.temp_password_expires_at && new Date(p.temp_password_expires_at) < new Date()) {
    await supabase.auth.signOut();
    return { error: "Das vorläufige Passwort ist abgelaufen. Bitte Kassenwart oder Admin um ein neues bitten." };
  }
  redirect(p.must_change_password ? "/passwort-aendern" : "/");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const pw = String(formData.get("password") ?? "");
  const pw2 = String(formData.get("password2") ?? "");
  const current = String(formData.get("current") ?? "");
  if (pw !== pw2) return { error: "Die beiden Passwörter stimmen nicht überein." };
  const bad = validateNewPassword(pw, current || undefined);
  if (bad) return { error: bad };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return { error: "Passwort konnte nicht geändert werden: " + error.message };

  await createAdminClient()
    .from("profiles")
    .update({ must_change_password: false, temp_password_expires_at: null })
    .eq("id", auth.user.id);
  redirect("/");
}

/** Antwort ist immer neutral, damit nicht verraten wird, ob eine Adresse existiert. */
export async function forgotPassword(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (email) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.APP_URL}/auth/callback?next=/passwort-neu`,
    });
  }
  return { ok: "Wenn die Adresse bekannt ist, wurde ein Link zum Zurücksetzen verschickt (1 Stunde gültig)." };
}

export async function setNewPassword(_: FormState, formData: FormData): Promise<FormState> {
  const pw = String(formData.get("password") ?? "");
  if (pw !== String(formData.get("password2") ?? "")) return { error: "Die beiden Passwörter stimmen nicht überein." };
  const bad = validateNewPassword(pw);
  if (bad) return { error: bad };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Der Link ist abgelaufen. Bitte erneut anfordern." };
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return { error: error.message };
  await createAdminClient()
    .from("profiles")
    .update({ must_change_password: false, temp_password_expires_at: null })
    .eq("id", auth.user.id);
  redirect("/");
}

export async function changeEmail(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Bitte eine gültige E-Mail-Adresse eingeben." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser(
    { email },
    { emailRedirectTo: `${process.env.APP_URL}/auth/callback?next=/konto` },
  );
  if (error) return { error: error.message };
  return { ok: "Bestätigungslinks wurden an die alte und die neue Adresse geschickt. Die Änderung gilt, sobald du beide Links angeklickt hast." };
}
