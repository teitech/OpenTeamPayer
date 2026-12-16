"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/db";
import { isIsoDate } from "@/lib/money";
import { todayBerlin } from "@/lib/schedule";
import { getSettings } from "@/lib/data";
import { DISABLED_MESSAGE } from "@/lib/settings";
import type { FormState } from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function refresh() {
  revalidatePath("/");
  revalidatePath("/bekanntmachung");
}

export async function saveAnnouncement(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireStaff();
  if (!(await getSettings()).features.messages) return { error: DISABLED_MESSAGE };
  const title = str(f, "title");
  const body = String(f.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  const expires = str(f, "expires_on");
  if (title.length > 100) return { error: "Die Überschrift darf höchstens 100 Zeichen haben." };
  if (!body || body.length > 2000) return { error: "Bitte einen Text mit höchstens 2000 Zeichen angeben." };
  if (expires && !isIsoDate(expires)) return { error: "Ungültiges Ablaufdatum." };
  if (expires && expires < todayBerlin()) return { error: "Das Ablaufdatum liegt in der Vergangenheit. Dann wäre der Hinweis sofort unsichtbar." };
  const { error } = await createAdminClient().from("announcement").upsert({
    id: true, title: title || null, body, expires_on: expires || null, updated_by: me.id, updated_at: new Date().toISOString(),
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: "Gespeichert. Alle Mitglieder sehen den Hinweis jetzt auf der Übersicht." };
}

export async function deleteAnnouncement(_: FormState): Promise<FormState> {
  await requireStaff();
  if (!(await getSettings()).features.messages) return { error: DISABLED_MESSAGE };
  const { error } = await createAdminClient().from("announcement").delete().eq("id", true);
  if (error) return { error: error.message };
  refresh();
  return { ok: "Bekanntmachung entfernt." };
}
