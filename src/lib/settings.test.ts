import { describe, expect, it } from "vitest";
import { linkify, toSettings } from "./settings";

describe("Einstellungen", () => {
  it("alle Module sind ohne Angaben an", () => {
    expect(toSettings(null).features).toEqual({ events: true, ranking: true, messages: true, payout: true });
  });
  it("ohne Termine gibt es kein Ranking", () => {
    expect(toSettings({ feature_events: false, feature_ranking: true }).features.ranking).toBe(false);
  });
  it("macht nur http/https zu Links, ohne Satzzeichen am Ende", () => {
    expect(linkify("Code: https://example.org/a.")).toEqual([
      { text: "Code: " },
      { text: "example.org/a", href: "https://example.org/a" },
      { text: "." },
    ]);
    expect(linkify("javascript:alert(1)")).toEqual([{ text: "javascript:alert(1)" }]);
  });
});
