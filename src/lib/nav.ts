/** Eine Menü-Definition für Seitenleiste (Computer) und untere Leiste (Handy). Reine Logik. */
import type { Feature } from "./settings";

export type NavIcon =
  | "home" | "account" | "events" | "ranking" | "message" | "team" | "cash" | "models" | "templates" | "announcement" | "log" | "settings" | "guide" | "broadcast";

export type NavItem = { href: string; label: string; short?: string; icon: NavIcon; group: "main" | "admin" };

export function buildNav(role: "admin" | "kassenwart" | "mitglied", features: Record<Feature, boolean>): NavItem[] {
  const staff = role !== "mitglied";
  const admin = role === "admin";
  const all: (NavItem | false)[] = [
    { href: "/", label: "Übersicht", icon: "home", group: "main" },
    { href: "/konto", label: "Mein Konto", short: "Konto", icon: "account", group: "main" },
    features.events && { href: "/termine", label: "Termine", icon: "events", group: "main" },
    features.ranking && { href: "/ranking", label: "Ranking", icon: "ranking", group: "main" },
    features.messages && { href: "/nachricht", label: "Nachricht", icon: "message", group: "main" },
    !staff && { href: "/mitglieder", label: "Team", icon: "team", group: "main" },
    { href: "/anleitung", label: "Anleitung", icon: "guide", group: "main" },
    staff && { href: "/mitglieder", label: "Mitglieder", icon: "team", group: "admin" },
    staff && { href: "/kasse", label: "Kasse", icon: "cash", group: "admin" },
    staff && { href: "/modelle", label: "Zahlungsmodelle", icon: "models", group: "admin" },
    staff && { href: "/vorlagen", label: "Mail-Vorlagen", icon: "templates", group: "admin" },
    staff && { href: "/rundmail", label: "Rundmail", icon: "broadcast", group: "admin" },
    staff && features.messages && { href: "/bekanntmachung", label: "Bekanntmachung", icon: "announcement", group: "admin" },
    admin && { href: "/protokoll", label: "Protokoll", icon: "log", group: "admin" },
    admin && { href: "/einstellungen", label: "Einstellungen", icon: "settings", group: "admin" },
  ];
  return all.filter((i): i is NavItem => Boolean(i));
}

/** Unterseiten zählen mit (z. B. /mitglieder/123 gehört zu „Mitglieder“). */
export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Handy: drei feste Plätze in der unteren Leiste, alles andere steht unter „Mehr“. */
export function splitForBottomBar(items: NavItem[]): { bar: NavItem[]; more: NavItem[] } {
  const bar = ["/", "/konto", "/termine", "/mitglieder"]
    .map((href) => items.find((i) => i.href === href))
    .filter((i): i is NavItem => Boolean(i))
    .slice(0, 3);
  return { bar, more: items.filter((i) => !bar.includes(i)) };
}
