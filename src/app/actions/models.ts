"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseAmount } from "@/lib/money";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const SPECIAL_FIELDS = [
  { key: "price_quarterly", label: "vierteljährlich" },
  { key: "price_half_yearly", label: "halbjährlich" },
  { key: "price_yearly", label: "jährlich" },
] as const;

export async function saveModel(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  const id = str(f, "id");
  const name = str(f, "name");
  const amount = parseAmount(f.get("monthly_amount"));
  if (!name) return { error: "Bitte einen Namen angeben." };
  if (amount === null || amount < 0) return { error: "Bitte einen gültigen Monatsbeitrag angeben." };
  const special: Record<string, number | null> = {};
  for (const { key, label } of SPECIAL_FIELDS) {
    if (str(f, key) === "") {
      special[key] = null; // leer = Monatsbeitrag × Monate
      continue;
    }
    const v = parseAmount(f.get(key));
    if (v === null || v < 0) return { error: `Bitte einen gültigen Sonderpreis (${label}) angeben oder das Feld leer lassen.` };
    special[key] = v;
  }
  const admin = createAdminClient();
  const values = { name, monthly_amount: amount, ...special };
  const q = id
    ? admin.from("payment_models").update(values).eq("id", id)
    : admin.from("payment_models").insert(values);
  const { error } = await q;
  if (error) return { error: error.message.includes("duplicate") ? "Dieser Name existiert bereits." : error.message };
  revalidatePath("/modelle");
  return { ok: id ? "Gespeichert. Gilt für künftige Fälligkeiten." : "Modell angelegt." };
}

export async function deleteModel(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  const id = str(f, "id");
  const admin = createAdminClient();
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("payment_model_id", id);
  if (count) return { error: `Das Modell ist noch ${count} Mitglied(ern) zugeordnet.` };
  const { error } = await admin.from("payment_models").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/modelle");
  return { ok: "Gelöscht." };
}
