import { describe, expect, it } from "vitest";
import { holidayName, REGIONS, type Region } from "./holidays";

const regions = Object.keys(REGIONS) as Region[];
const where = (date: string) => regions.filter((r) => holidayName(date, r)).sort();

describe("Feiertage der Länder", () => {
  it("bundesweite gelten überall", () => {
    for (const d of ["2026-01-01", "2026-04-03", "2026-04-06", "2026-05-01", "2026-05-14", "2026-05-25", "2026-10-03", "2026-12-25", "2026-12-26"]) {
      expect(where(d)).toHaveLength(16);
    }
  });
  it("Länderfeiertage gelten nur dort", () => {
    expect(where("2026-01-06")).toEqual(["BW", "BY", "ST"]);
    expect(where("2026-03-08")).toEqual(["BE", "MV"]);
    expect(where("2026-06-04")).toEqual(["BW", "BY", "HE", "NW", "RP", "SL"]); // Fronleichnam
    expect(where("2026-08-15")).toEqual(["SL"]);
    expect(where("2026-09-20")).toEqual(["TH"]);
    expect(where("2026-10-31")).toEqual(["BB", "HB", "HH", "MV", "NI", "SH", "SN", "ST", "TH"]);
    expect(where("2026-11-01")).toEqual(["BW", "BY", "NW", "RP", "SL"]);
    expect(where("2026-04-05")).toEqual(["BB"]); // Ostersonntag
  });
  it("Buß- und Bettag in Sachsen", () => {
    expect(holidayName("2026-11-18", "SN")).toBe("Buß- und Bettag");
    expect(holidayName("2027-11-17", "SN")).toBe("Buß- und Bettag");
    expect(holidayName("2023-11-22", "SN")).toBe("Buß- und Bettag");
    expect(holidayName("2026-11-18", "BY")).toBeNull();
  });
  it("ohne Angabe gilt Niedersachsen", () => {
    expect(holidayName("2026-10-31")).toBe("Reformationstag");
    expect(holidayName("2026-12-24")).toBeNull();
  });
});
