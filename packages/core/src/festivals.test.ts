import { describe, expect, it } from "vitest";
import { easterSunday, nthWeekday, occurrence, upcomingOccurrences } from "./festivals";

describe("easterSunday", () => {
  it("matches published Western and Orthodox dates", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(easterSunday(2028)).toBe("2028-04-16");
    expect(easterSunday(2026, "orthodox")).toBe("2026-04-12");
    expect(easterSunday(2027, "orthodox")).toBe("2027-05-02");
    expect(easterSunday(2028, "orthodox")).toBe("2028-04-16");
  });
});

describe("nthWeekday", () => {
  it("finds first and last weekdays", () => {
    expect(nthWeekday(2027, 8, 3, -1)).toBe("2027-08-25"); // La Tomatina: last Wednesday of August
    expect(nthWeekday(2027, 9, 0, 1)).toBe("2027-09-05"); // Regata Storica: first Sunday of September
    expect(nthWeekday(2027, 7, 0, 3)).toBe("2027-07-18"); // Redentore: third Sunday of July
  });
});

describe("occurrence", () => {
  it("handles each rule kind", () => {
    // Rio Carnival: Saturday before Ash Wednesday to Shrove Tuesday.
    expect(occurrence({ kind: "easter", from: -50, to: -47 }, 2027)).toEqual({ start: "2027-02-06", end: "2027-02-09" });
    expect(occurrence({ kind: "fixed", start: "12-31", end: "01-01" }, 2026)).toEqual({ start: "2026-12-31", end: "2027-01-01" });
    expect(occurrence({ kind: "nthWeekday", month: 6, weekday: 5, n: -1, days: 3 }, 2027)).toEqual({ start: "2027-06-25", end: "2027-06-27" });
    // Redentore: the Saturday before the third Sunday of July, two days.
    expect(occurrence({ kind: "nthWeekday", month: 7, weekday: 0, n: 3, offset: -1, days: 2 }, 2027)).toEqual({ start: "2027-07-17", end: "2027-07-18" });
    expect(occurrence({ kind: "dates", byYear: { 2027: ["2027-11-13", "2027-11-15"] } }, 2028)).toBeNull();
  });

  it("keeps only occurrences that haven't ended", () => {
    const songkran = { kind: "fixed", start: "04-13", end: "04-15" } as const;
    expect(upcomingOccurrences(songkran, "2026-12-17")).toEqual([{ start: "2027-04-13", end: "2027-04-15" }]);
    expect(upcomingOccurrences(songkran, "2026-04-14")).toHaveLength(2);
  });
});
