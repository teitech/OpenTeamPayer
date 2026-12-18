import type { NavIcon } from "@/lib/nav";

const PATHS: Record<NavIcon | "more", string> = {
  home: "M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6",
  account: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  events: "M5 5h14a1 1 0 011 1v14H4V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4",
  ranking: "M8 4h8v5a4 4 0 01-8 0zM8 6H4v1a4 4 0 004 4M16 6h4v1a4 4 0 01-4 4M12 13v4M8 21h8M10 17h4",
  message: "M4 6h16v12H4zM4 7l8 6 8-6",
  team: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20a7 7 0 0114 0M16 5a3 3 0 010 6M18 14a6 6 0 014 6",
  cash: "M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2",
  models: "M4 6h16M4 12h16M4 18h10",
  templates: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  announcement: "M4 10v4h3l9 5V5L7 10zM19 9a4 4 0 010 6",
  log: "M12 8v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z",
  settings: "M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4",
  broadcast: "M7 8h13v10H7zM7 9l6.5 5L20 9M4 5h13",
  guide: "M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2zM4 21V5M8 7h6M8 11h6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  );
}
