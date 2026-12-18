import { describe, expect, it } from "vitest";
import { addMonths, dueAmount, addDays, priceFor } from "./schedule";
import { balance, isOverdue, type LedgerEntry } from "./ledger";
import { buildSeries, niceTicks } from "./cashchart";

describe("schedule", () => {
  it("rechnet Monatsende sicher und behält den Ankertag", () => {
    expect(addMonths("2026-01-31", 1, 31)).toBe("2026-02-28");
    expect(addMonths("2026-02-28", 1, 31)).toBe("2026-03-31");
    expect(addMonths("2028-01-31", 1, 31)).toBe("2028-02-29");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
    expect(addMonths("2026-12-01", 12)).toBe("2027-12-01");
  });
  it("Betrag = Monatsbeitrag × Intervall", () => {
    expect(dueAmount(25, "monatlich")).toBe(25);
    expect(dueAmount(25, "vierteljaehrlich")).toBe(75);
    expect(dueAmount(25, "halbjaehrlich")).toBe(150);
    expect(dueAmount(25, "jaehrlich")).toBe(300);
    expect(dueAmount(25, "pausiert")).toBe(0);
    expect(dueAmount(0.1, "monatlich")).toBe(0.1);
  });
  it("Sonderpreis hat Vorrang, ohne Sonderpreis gilt Monatsbeitrag × Monate", () => {
    const meister = { monthly_amount: "8.50", price_quarterly: "25.00", price_half_yearly: null, price_yearly: null };
    expect(priceFor(meister, "vierteljaehrlich")).toBe(25);
    expect(priceFor(meister, "monatlich")).toBe(8.5);
    expect(priceFor(meister, "halbjaehrlich")).toBe(51);
    expect(priceFor(meister, "jaehrlich")).toBe(102);
    expect(priceFor(meister, "pausiert")).toBe(0);
    expect(priceFor({ monthly_amount: 8.5 }, "vierteljaehrlich")).toBe(25.5);
    expect(priceFor({ monthly_amount: 8.5, price_yearly: 90 }, "jaehrlich")).toBe(90);
    expect(priceFor({ monthly_amount: 8.5, price_quarterly: 0 }, "vierteljaehrlich")).toBe(0);
  });
  it("addDays", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

const e = (p: Partial<LedgerEntry> & Pick<LedgerEntry, "id" | "type" | "amount">): LedgerEntry => ({
  due_date: null,
  reverses_id: null,
  ...p,
});

describe("ledger", () => {
  it("Gutschrift senkt die nächste Zahlung (25 − 5 = 20)", () => {
    const entries = [
      e({ id: "1", type: "forderung", amount: 25, due_date: "2026-12-01" }),
      e({ id: "2", type: "gutschrift", amount: -5 }),
    ];
    expect(balance(entries)).toBe(20);
  });
  it("Überzahlung wird Guthaben", () => {
    expect(
      balance([
        e({ id: "1", type: "forderung", amount: 25, due_date: "2026-12-01" }),
        e({ id: "2", type: "zahlung", amount: -30 }),
      ]),
    ).toBe(-5);
  });
  it("Verzug erst nach Karenz", () => {
    const entries = [e({ id: "1", type: "forderung", amount: 25, due_date: "2026-12-01" })];
    expect(isOverdue(entries, 7, "2026-12-08")).toBe(false);
    expect(isOverdue(entries, 7, "2026-12-09")).toBe(true);
  });
  it("Vorschuss: kein Verzug bis Rückzahlungsdatum plus Karenz", () => {
    const advance = [e({ id: "1", type: "belastung", amount: 20, due_date: "2026-12-01" })];
    expect(isOverdue(advance, 7, "2026-12-08")).toBe(false);
    expect(isOverdue(advance, 7, "2026-12-09")).toBe(true);
    expect(isOverdue([e({ id: "2", type: "belastung", amount: 20 })], 7, "2026-12-01")).toBe(true);
  });
  it("Bezahlt = kein Verzug, Teilzahlung = Verzug", () => {
    const claim = e({ id: "1", type: "forderung", amount: 25, due_date: "2026-01-01" });
    expect(isOverdue([claim, e({ id: "2", type: "zahlung", amount: -25 })], 7, "2026-03-01")).toBe(false);
    expect(isOverdue([claim, e({ id: "2", type: "zahlung", amount: -10 })], 7, "2026-03-01")).toBe(true);
  });
  it("Neue Forderung innerhalb Karenz überdeckt keine alte offene", () => {
    const entries = [
      e({ id: "1", type: "forderung", amount: 25, due_date: "2026-01-01" }),
      e({ id: "2", type: "forderung", amount: 25, due_date: "2026-02-01" }),
      e({ id: "3", type: "zahlung", amount: -25 }),
    ];
    // älteste wird zuerst beglichen, Februar-Forderung ist in Karenz → kein Verzug
    expect(isOverdue(entries, 7, "2026-02-03")).toBe(false);
    expect(isOverdue(entries, 7, "2026-02-20")).toBe(true);
  });
});

describe("cashchart", () => {
  const days = [
    { day: "2026-09-10", net: 50 },
    { day: "2026-10-01", net: -12.5 },
    { day: "2026-10-01", net: 20 },
    { day: "2026-10-20", net: -5 },
  ];
  it("Stufenverlauf: Anfangsstand, Tagessummen, Endpunkt heute", () => {
    const s = buildSeries(days, "1m", "2026-11-05");
    expect(s.start).toBe("2026-10-05");
    expect(s.startValue).toBe(57.5);
    expect(s.points.map((p) => [p.date, p.value])).toEqual([
      ["2026-10-05", 57.5],
      ["2026-10-20", 52.5],
      ["2026-11-05", 52.5],
    ]);
    expect(s.endValue).toBe(52.5);
  });
  it("Alles beginnt am Tag vor der ersten Buchung bei 0", () => {
    const s = buildSeries(days, "all", "2026-11-05");
    expect(s.points[0]).toEqual({ date: "2026-09-09", value: 0, delta: null });
    expect(s.points[1]).toEqual({ date: "2026-09-10", value: 50, delta: 50 });
    expect(s.points[2]).toEqual({ date: "2026-10-01", value: 57.5, delta: 7.5 });
  });
  it("ohne Buchungen: Start und Ende heute, Stand 0", () => {
    const s = buildSeries([], "3m", "2026-11-05");
    expect(s.endValue).toBe(0);
    expect(s.points.length).toBe(2);
    expect(buildSeries([], "all", "2026-11-05").points.length).toBe(1);
  });
  it("Endstand stimmt mit der Summe aller Buchungen überein", () => {
    expect(buildSeries(days, "1y", "2026-11-05").endValue).toBe(52.5);
  });
  it("niceTicks liefert runde Werte inkl. 0", () => {
    expect(niceTicks(0, 100, 4)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(0, 62.1, 4)).toEqual([0, 20, 40, 60]);
    expect(niceTicks(-30, 90, 4)).toContain(0);
  });
});

import { renderTemplate, unknownPlaceholders, type TemplateVars } from "./mailtemplate";

describe("Mail-Vorlagen", () => {
  const vars: TemplateVars = { Anrede: "Liebe Eva,", Vorname: "Eva", Nachname: "Muster", "Offener Betrag": "25,00 €", Absender: "Max Kasse" };
  it("ersetzt bekannte Platzhalter", () => {
    expect(renderTemplate("{Anrede} offen: {Offener Betrag} ({Vorname} {Nachname}) – {Absender}", vars)).toBe(
      "Liebe Eva, offen: 25,00 € (Eva Muster) – Max Kasse",
    );
  });
  it("wertet eingesetzte Werte nicht erneut aus", () => {
    expect(renderTemplate("{Vorname}", { ...vars, Vorname: "{Nachname}" })).toBe("{Nachname}");
  });
  it("lässt unbekannte Platzhalter stehen und meldet sie", () => {
    expect(renderTemplate("Hi {Foo}", vars)).toBe("Hi {Foo}");
    expect(unknownPlaceholders("{Vorname} {Offener Betrg} {Foo}")).toEqual(["Offener Betrg", "Foo"]);
  });
});

import { berlinToUtcMs, isLocked, nextWeekdayDates, weekdayOf, fmtEventDate } from "./eventtime";

describe("Termine: Zeit", () => {
  it("rechnet Berlin-Zeit korrekt um (Winter- und Sommerzeit)", () => {
    expect(new Date(berlinToUtcMs("2026-11-13", "09:00")).toISOString()).toBe("2026-11-13T08:00:00.000Z");
    expect(new Date(berlinToUtcMs("2026-07-10", "09:00")).toISOString()).toBe("2026-07-10T07:00:00.000Z");
    expect(new Date(berlinToUtcMs("2026-03-29", "09:00")).toISOString()).toBe("2026-03-29T07:00:00.000Z");
  });
  it("kennt Wochentage", () => {
    expect(weekdayOf("2026-11-13")).toBe(5);
    expect(fmtEventDate("2026-11-13")).toBe("Fr 13.11.2026");
  });
  it("sperrt ab Anmeldeschluss, sonst ab Beginn", () => {
    const e = { event_date: "2026-11-13", event_time: "09:00:00", deadline_hours: 21 };
    const start = berlinToUtcMs("2026-11-13", "09:00");
    expect(isLocked(e, start - 22 * 3600_000)).toBe(false);
    expect(isLocked(e, start - 21 * 3600_000)).toBe(true);
    expect(isLocked({ ...e, deadline_hours: null }, start - 1000)).toBe(false);
    expect(isLocked({ ...e, deadline_hours: null }, start)).toBe(true);
  });
  it("liefert die nächsten Wochentage ab heute", () => {
    expect(nextWeekdayDates("2026-11-06", 5, 3)).toEqual(["2026-11-06", "2026-11-13", "2026-11-20"]);
    expect(nextWeekdayDates("2026-11-07", 5, 2)).toEqual(["2026-11-13", "2026-11-20"]);
  });
});

import { needsBuyer } from "./eventtime";

describe("Einkäufer-Hinweis", () => {
  it("meldet fehlenden Einkäufer ab einem Tag vorher", () => {
    expect(needsBuyer({ event_date: "2026-11-13", cancelled: false }, 0, "2026-11-12")).toBe(true);
    expect(needsBuyer({ event_date: "2026-11-13", cancelled: false }, 0, "2026-11-13")).toBe(true);
    expect(needsBuyer({ event_date: "2026-11-13", cancelled: false }, 0, "2026-11-11")).toBe(false);
    expect(needsBuyer({ event_date: "2026-11-13", cancelled: false }, 1, "2026-11-12")).toBe(false);
    expect(needsBuyer({ event_date: "2026-11-13", cancelled: true }, 0, "2026-11-12")).toBe(false);
  });
});

import { toSettings } from "./settings";
import { breakdownLabel, portionBreakdown, shoppingSummary } from "./shopping";

describe("Einkaufskachel", () => {
  it("schlüsselt Brötchen pro Person auf", () => {
    expect(portionBreakdown([2, 2, 1, 3, 2, 1])).toEqual([{ people: 1, each: 3 }, { people: 3, each: 2 }, { people: 2, each: 1 }]);
    expect(breakdownLabel({ people: 1, each: 1 })).toBe("1 Person mit 1 Brötchen");
  });
  it("erzeugt den Kopiertext", () => {
    expect(shoppingSummary("Frühstück", "Fr 13.11.2026", 9, 17, ["A B", "C D"])).toBe("Frühstück Fr 13.11.2026: 9 Personen, 17 Brötchen. Einkauf: A B, C D");
    expect(shoppingSummary("Frühstück", "Fr 13.11.2026", 1, 1, [])).toBe("Frühstück Fr 13.11.2026: 1 Person, 1 Brötchen.");
  });
  it("nutzt eigene Bezeichnungen und kann Portionen ausblenden", () => {
    const kuchen = { enabled: true, singular: "Stück Kuchen", plural: "Stücke Kuchen", defaultCount: 1, max: 3 };
    expect(breakdownLabel({ people: 2, each: 1 }, kuchen)).toBe("2 Personen mit 1 Stück Kuchen");
    expect(breakdownLabel({ people: 1, each: 3 }, kuchen)).toBe("1 Person mit 3 Stücke Kuchen");
    expect(shoppingSummary("Kaffee", "Mo", 4, 6, [], kuchen)).toBe("Kaffee Mo: 4 Personen, 6 Stücke Kuchen.");
    expect(shoppingSummary("Kaffee", "Mo", 4, 4, ["A B"], { ...kuchen, enabled: false })).toBe("Kaffee Mo: 4 Personen. Einkauf: A B");
  });
  it("liest Portionen-Einstellungen mit Standardwerten", () => {
    expect(toSettings(null).portions).toEqual({ enabled: true, singular: "Brötchen", plural: "Brötchen", defaultCount: 2, max: 5 });
    expect(toSettings({ portions_enabled: false, portion_singular: "Pizza", portion_plural: "Pizzen", portion_default: 1, portion_max: 2 }).portions)
      .toEqual({ enabled: false, singular: "Pizza", plural: "Pizzen", defaultCount: 1, max: 2 });
  });
});

import { cups, rankStandings, shoppingPoints } from "./ranking";

describe("Ranking", () => {
  it("zeigt Kaffeetassen", () => {
    expect(cups(0)).toBe("–");
    expect(cups(3)).toBe("☕☕☕");
    expect(cups(12)).toBe("☕ × 12");
  });
  it("vergibt Plätze mit Gleichstand", () => {
    const r = rankStandings([
      { id: "a", name: "Anna", points: 5 },
      { id: "b", name: "Ben", points: 5 },
      { id: "c", name: "Cem", points: 3 },
      { id: "d", name: "Dora", points: 0 },
    ]);
    expect(r.map((x) => x.place)).toEqual([1, 1, 3, 4]);
  });
  it("gibt 2 Punkte nur für den ersten kurzfristigen Einkäufer", () => {
    const day = (iso: string) => iso.slice(0, 10);
    const early = { member_id: "x", created_at: "2026-11-05T10:00:00Z" };
    const late1 = { member_id: "y", created_at: "2026-11-12T08:00:00Z" };
    const late2 = { member_id: "z", created_at: "2026-11-12T09:00:00Z" };
    const all = [early, late1, late2];
    expect(shoppingPoints(early, all, "2026-11-13", day)).toEqual({ points: 1, bonus: false });
    expect(shoppingPoints(late1, [late1, late2], "2026-11-13", day)).toEqual({ points: 2, bonus: true });
    expect(shoppingPoints(late2, [late1, late2], "2026-11-13", day)).toEqual({ points: 1, bonus: false });
    expect(shoppingPoints(late1, all, "2026-11-13", day)).toEqual({ points: 1, bonus: false });
  });
});

import { holidayName } from "./holidays";

describe("Feiertage Niedersachsen", () => {
  it("kennt feste und bewegliche Feiertage", () => {
    expect(holidayName("2026-10-03")).toBe("Tag der Deutschen Einheit");
    expect(holidayName("2026-10-31")).toBe("Reformationstag");
    expect(holidayName("2026-04-03")).toBe("Karfreitag");
    expect(holidayName("2026-04-06")).toBe("Ostermontag");
    expect(holidayName("2026-05-14")).toBe("Christi Himmelfahrt");
    expect(holidayName("2026-05-25")).toBe("Pfingstmontag");
    expect(holidayName("2027-03-26")).toBe("Karfreitag");
  });
  it("meldet normale Tage nicht", () => {
    expect(holidayName("2026-11-13")).toBeNull();
    expect(holidayName("2026-12-24")).toBeNull();
  });
});

import { badBroadcastPlaceholders, buildBroadcast } from "./broadcast";
describe("Rundmail", () => {
  it("setzt Anrede, Platzhalter und Gruß", () => {
    const m = buildBroadcast("Neue Adresse für {Vorname}", "wir sind umgezogen.\nBis bald!", { greeting: "Liebe Anna,", firstName: "Anna", lastName: "Muster" }, "Bernd Test");
    expect(m.subject).toBe("Neue Adresse für Anna");
    expect(m.lines).toEqual(["Liebe Anna,", "", "wir sind umgezogen.", "Bis bald!", "", "Viele Grüße", "Bernd Test"]);
  });
  it("erkennt nicht erlaubte Platzhalter", () => {
    expect(badBroadcastPlaceholders("{Vorname} {Absender} {Nachname}")).toEqual([]);
    expect(badBroadcastPlaceholders("{Offener Betrag} {Vornam}")).toEqual(["Offener Betrag", "Vornam"]);
  });
  it("Betreff bleibt einzeilig", () => {
    expect(buildBroadcast("a\nb", "x", { greeting: "Hallo A,", firstName: "A", lastName: "B" }, "C").subject).toBe("a b");
  });
});
