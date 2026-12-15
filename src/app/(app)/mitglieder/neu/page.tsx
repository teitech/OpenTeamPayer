import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { MemberForm } from "@/components/MemberForm";
import { createMember } from "@/app/actions/members";

export default async function NewMember() {
  const me = await requireStaff();
  const { data: models } = await createAdminClient().from("payment_models").select("*").order("monthly_amount", { ascending: false });
  return (
    <div className="card space-y-4 max-w-2xl">
      <h1 className="text-2xl font-bold">Mitglied anlegen</h1>
      <p className="muted">Das Mitglied erhält per E-Mail ein vorläufiges Passwort (7 Tage gültig) und muss es bei der ersten Anmeldung ändern.</p>
      <MemberForm
        action={createMember}
        models={(models ?? []).map((m) => ({ ...m, monthly_amount: Number(m.monthly_amount) }))}
        isAdmin={me.role === "admin"}
        submit="Mitglied anlegen"
      />
    </div>
  );
}
