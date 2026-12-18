import { describe, expect, it } from "vitest";
import { buildNav, isActive, splitForBottomBar } from "./nav";

const all = { events: true, ranking: true, messages: true, payout: true };

describe("Navigation", () => {
  it("Mitglieder sehen keine Verwaltung", () => {
    const items = buildNav("mitglied", all);
    expect(items.every((i) => i.group === "main")).toBe(true);
    expect(items.map((i) => i.label)).toContain("Team");
  });
  it("Rundmail nur für Admin und Kassenwart", () => {
    expect(buildNav("mitglied", all).map((i) => i.href)).not.toContain("/rundmail");
    expect(buildNav("kassenwart", all).map((i) => i.href)).toContain("/rundmail");
  });
  it("Anleitung steht für alle im Menü", () => {
    expect(buildNav("mitglied", all).map((i) => i.href)).toContain("/anleitung");
    expect(buildNav("admin", all).map((i) => i.href)).toContain("/anleitung");
  });
  it("Protokoll und Einstellungen nur für Admin", () => {
    const hrefs = buildNav("kassenwart", all).map((i) => i.href);
    expect(hrefs).toContain("/kasse");
    expect(hrefs).not.toContain("/einstellungen");
    expect(buildNav("admin", all).map((i) => i.href)).toContain("/einstellungen");
  });
  it("ausgeschaltete Module fehlen, die untere Leiste rückt nach", () => {
    const items = buildNav("admin", { events: false, ranking: false, messages: false, payout: true });
    expect(items.map((i) => i.href)).not.toContain("/termine");
    expect(items.map((i) => i.href)).not.toContain("/bekanntmachung");
    expect(splitForBottomBar(items).bar.map((i) => i.href)).toEqual(["/", "/konto", "/mitglieder"]);
  });
  it("Unterseiten markieren den Menüpunkt", () => {
    expect(isActive("/mitglieder/123", "/mitglieder")).toBe(true);
    expect(isActive("/konto", "/")).toBe(false);
    expect(isActive("/kassenbuch", "/kasse")).toBe(false);
  });
});
