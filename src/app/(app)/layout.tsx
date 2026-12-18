import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/mail";
import { AppFooter } from "@/components/AppFooter";
import { PaymentCelebration } from "@/components/PaymentCelebration";
import { BottomNav, Sidebar } from "@/components/Navigation";
import { createClient } from "@/lib/db";
import { getSettings, loadCelebration } from "@/lib/data";
import { buildNav } from "@/lib/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const celebration = await loadCelebration(await createClient(), me);
  const items = buildNav(me.role, (await getSettings()).features);
  const who = `${me.first_name} ${me.last_name} · ${ROLE_LABELS[me.role][me.gender]}`;
  return (
    <div className="md:flex">
      <Sidebar items={items} who={who} />
      <div className="flex-1 min-w-0">
        <div className="mx-auto max-w-5xl p-4 pb-24 md:pb-4 space-y-5">
          <header className="md:hidden flex items-center">
            <Link href="/" className="text-mint font-bold flex items-center gap-2" aria-label="OpenTeamPayer, zur Übersicht">
              <img src="/openteampayer-logo.svg" alt="" width={36} height={36} />
              OpenTeamPayer
            </Link>
          </header>
          {celebration && <PaymentCelebration {...celebration} />}
          <main>{children}</main>
          <AppFooter guide />
        </div>
      </div>
      <BottomNav items={items} who={who} />
    </div>
  );
}
