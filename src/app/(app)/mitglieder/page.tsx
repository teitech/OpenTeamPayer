import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_LABELS, type Gender } from "@/lib/mail";
import { fmtEuro } from "@/lib/format";
import { balance, isOverdue, type LedgerEntry } from "@/lib/ledger";
import { SCHEDULE_LABELS, todayBerlin, type Schedule } from "@/lib/schedule";

type Row = { id: string; first_name: string; last_name: string; email: string; role: "admin" | "kassenwart" | "mitglied"; gender: Gender; in_verzug: boolean };

const OverdueIcon = ({ on }: { on: boolean }) =>
  on ? (
    <span title="Zahlung überfällig" role="img" aria-label="Zahlung überfällig" className="badge badge-warn">⚠ Verzug</span>
  ) : (
    <span title="Alles in Ordnung" role="img" aria-label="kein Verzug" className="text-mint">✔</span>
  );

export default async function Members() {
  const me = await requireUser();
  const supabase = await createClient();
  const { data: team } = await supabase.rpc("team_list");
  const rows = (team ?? []) as Row[];
  const staff = me.role !== "mitglied";

  // Mitglieds-Sicht: nur Vorname, Nachname, E-Mail, Rolle + Verzug-Icon
  if (!staff) {
    return (
      <div className="card space-y-3">
        <h1 className="text-2xl font-bold">Team</h1>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Name</th><th>E-Mail</th><th>Rolle</th><th>Zahlung</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.first_name} {r.last_name}</td>
                  <td>{r.email}</td>
                  <td>{ROLE_LABELS[r.role][r.gender]}</td>
                  <td><OverdueIcon on={r.in_verzug} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ data: profiles }, { data: ledger }, { data: models }, { data: settings }] = await Promise.all([
    admin.from("profiles").select("id, first_name, last_name, email, role, gender, schedule, next_due_date, payment_model_id").eq("active", true).order("last_name"),
    admin.from("member_ledger").select("id, member_id, type, amount, due_date, reverses_id"),
    admin.from("payment_models").select("id, name"),
    admin.from("app_settings").select("grace_days").single(),
  ]);
  const today = todayBerlin();
  const modelName = Object.fromEntries((models ?? []).map((m) => [m.id, m.name]));
  const byMember = new Map<string, LedgerEntry[]>();
  for (const e of ledger ?? []) {
    const arr = byMember.get(e.member_id) ?? [];
    arr.push({ ...e, amount: Number(e.amount) } as LedgerEntry);
    byMember.set(e.member_id, arr);
  }

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Mitglieder</h1>
        <Link href="/mitglieder/neu" className="btn">+ Mitglied anlegen</Link>
      </div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead><tr><th>Name</th><th>Rolle</th><th>Modell / Fälligkeit</th><th className="text-right">Konto</th><th>Zahlung</th></tr></thead>
          <tbody>
            {(profiles ?? []).map((p) => {
              const entries = byMember.get(p.id) ?? [];
              const open = balance(entries);
              return (
                <tr key={p.id}>
                  <td>
                    <Link href={`/mitglieder/${p.id}`} className="text-accent font-semibold underline">{p.first_name} {p.last_name}</Link>
                    <div className="muted text-sm">{p.email}</div>
                  </td>
                  <td>{ROLE_LABELS[p.role as "admin"][p.gender as Gender]}</td>
                  <td>{modelName[p.payment_model_id]} · {SCHEDULE_LABELS[p.schedule as Schedule]}</td>
                  <td className={`text-right font-semibold ${open > 0 ? "text-danger" : "text-mint"}`}>{open > 0 ? `${fmtEuro(open)} offen` : open < 0 ? `${fmtEuro(-open)} Guthaben` : "–"}</td>
                  <td><OverdueIcon on={isOverdue(entries, settings?.grace_days ?? 7, today)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
