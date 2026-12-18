"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/app/actions/auth";
import { isActive, splitForBottomBar, type NavItem } from "@/lib/nav";
import { Icon } from "./NavIcons";
import { ThemeToggle } from "./ThemeToggle";

type Props = { items: NavItem[]; who: string };

function Row({ item, pathname, onClick }: { item: NavItem; pathname: string; onClick?: () => void }) {
  const active = isActive(pathname, item.href);
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} onClick={onClick} className={`nav-row ${active ? "nav-active" : ""}`}>
      <Icon name={item.icon} />
      {item.label}
    </Link>
  );
}

function Groups({ items, pathname, onClick }: { items: NavItem[]; pathname: string; onClick?: () => void }) {
  const groups = [
    { title: "Allgemein", items: items.filter((i) => i.group === "main") },
    { title: "Verwaltung", items: items.filter((i) => i.group === "admin") },
  ].filter((g) => g.items.length > 0);
  return groups.map((g) => (
    <div key={g.title} className="space-y-1">
      <p className="muted text-xs font-bold uppercase tracking-wide px-3">{g.title}</p>
      {g.items.map((i) => <Row key={i.href} item={i} pathname={pathname} onClick={onClick} />)}
    </div>
  ));
}

function Account({ who }: { who: string }) {
  return (
    <div className="space-y-2">
      <p className="muted text-sm px-3 break-words">{who}</p>
      <div className="grid grid-cols-2 gap-2">
        <ThemeToggle />
        <form action={logout}>
          <button className="btn btn-ghost w-full !px-2">Abmelden</button>
        </form>
      </div>
    </div>
  );
}

/** Seitenleiste links (ab mittlerer Breite). */
export function Sidebar({ items, who }: Props) {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex print:hidden sticky top-0 h-dvh w-60 shrink-0 flex-col gap-3 p-3 border-r border-[var(--card-border)] bg-[var(--card)]">
      <Link href="/" className="text-mint font-bold flex items-center gap-2 px-2" aria-label="OpenTeamPayer, zur Übersicht">
        <img src="/openteampayer-logo.svg" alt="" width={44} height={44} />
        OpenTeamPayer
      </Link>
      <nav aria-label="Hauptnavigation" className="min-h-0 flex-1 overflow-y-auto space-y-3">
        <Groups items={items} pathname={pathname} />
      </nav>
      <div className="border-t border-[var(--card-border)] pt-3">
        <Account who={who} />
      </div>
    </aside>
  );
}

/** Untere Leiste (Handy) mit „Mehr“. */
export function BottomNav({ items, who }: Props) {
  const pathname = usePathname();
  // Merkt sich, auf welcher Seite geöffnet wurde: nach einem Seitenwechsel ist „Mehr“ wieder zu.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = () => setOpenOn(null);
  const { bar, more } = splitForBottomBar(items);
  const moreActive = more.some((i) => isActive(pathname, i.href));

  return (
    <div className="md:hidden print:hidden" onKeyDown={(e) => e.key === "Escape" && close()}>
      {open && <button type="button" aria-label="Menü schließen" className="fixed inset-0 z-30 bg-black/50" onClick={close} />}
      {open && (
        <nav id="mehr-menue" aria-label="Weitere Menüpunkte" className="fixed inset-x-0 bottom-16 z-40 max-h-[70dvh] overflow-y-auto space-y-5 rounded-t-2xl border-t border-[var(--card-border)] bg-[var(--bg)] p-3">
          <Groups items={more} pathname={pathname} onClick={close} />
          <Account who={who} />
        </nav>
      )}
      <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 h-16 border-t border-[var(--card-border)] bg-[var(--bg)] pb-[env(safe-area-inset-bottom)]">
        {bar.map((i) => {
          const active = !open && isActive(pathname, i.href);
          return (
            <Link key={i.href} href={i.href} onClick={close} aria-current={active ? "page" : undefined} className={`nav-tab ${active ? "nav-active" : ""}`}>
              <Icon name={i.icon} />
              {i.short ?? i.label}
            </Link>
          );
        })}
        <button type="button" aria-expanded={open} aria-controls="mehr-menue" onClick={() => setOpenOn(open ? null : pathname)} className={`nav-tab ${open || moreActive ? "nav-active" : ""}`}>
          <Icon name="more" />
          Mehr
        </button>
      </nav>
    </div>
  );
}
