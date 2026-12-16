import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ROLE_LABELS } from "@/lib/mail";
import { AppFooter } from "@/components/AppFooter";
import { PaymentCelebration } from "@/components/PaymentCelebration";
import { createClient } from "@/lib/db";
import { getSettings, loadCelebration } from "@/lib/data";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const staff = me.role !== "mitglied";
  const celebration = await loadCelebration(await createClient(), me);
  const { features } = await getSettings();
  const links = [
    { href: "/", label: "Übersicht" },
    { href: "/konto", label: "Mein Konto" },
    ...(features.events ? [{ href: "/termine", label: "Termine" }] : []),
    ...(features.ranking ? [{ href: "/ranking", label: "Ranking" }] : []),
    ...(features.messages ? [{ href: "/nachricht", label: "Nachricht" }] : []),
    { href: "/mitglieder", label: staff ? "Mitglieder" : "Team" },
    ...(staff ? [{ href: "/kasse", label: "Kasse" }, { href: "/modelle", label: "Zahlungsmodelle" }, { href: "/vorlagen", label: "Mail-Vorlagen" }, ...(features.messages ? [{ href: "/bekanntmachung", label: "Bekanntmachung" }] : [])] : []),
    ...(me.role === "admin" ? [{ href: "/protokoll", label: "Protokoll" }, { href: "/einstellungen", label: "Einstellungen" }] : []),
  ];
  return (
    <div className="mx-auto max-w-5xl p-4 space-y-5">
      <header className="card flex flex-wrap items-center gap-3 justify-between">
        <div>
          <Link href="/" className="text-mint font-bold flex items-center gap-2 w-fit" aria-label="TeamPayer, zur Übersicht">
            <img src="/teampayer-logo.svg" alt="" width={44} height={44} />
            TeamPayer
          </Link>
          <p className="muted text-sm">
            {me.first_name} {me.last_name} · {ROLE_LABELS[me.role][me.gender]}
          </p>
        </div>
        <nav className="flex flex-wrap gap-2" aria-label="Hauptnavigation">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="btn btn-ghost">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          <ThemeToggle />
          <form action={logout}>
            <button className="btn btn-ghost">Abmelden</button>
          </form>
        </div>
      </header>
      {celebration && <PaymentCelebration {...celebration} />}
      <main>{children}</main>
      <AppFooter guide />
    </div>
  );
}
