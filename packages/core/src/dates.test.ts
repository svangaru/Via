import { describe, it, expect } from "vitest";
import { addDays, daysBetween, dateOverlaps, formatDate, todayInZone, todayIso } from "./dates";

describe("dates", () => {
  it("counts inclusive days between two dates", () => {
    expect(daysBetween("2026-06-20", "2026-06-27")).toBe(8);
    expect(daysBetween("2026-06-20", "2026-06-20")).toBe(1);
  });

  it("adds days across month boundaries", () => {
    expect(addDays("2026-06-29", 3)).toBe("2026-07-02");
  });

  it("detects event-date overlap inclusively", () => {
    expect(dateOverlaps("2026-06-24", "2026-06-24", "2026-06-24")).toBe(true);
    expect(dateOverlaps("2026-06-15", "2026-06-12", "2026-09-05")).toBe(true);
    expect(dateOverlaps("2026-06-11", "2026-06-12", "2026-09-05")).toBe(false);
  });

  it("formats an ISO date for display", () => {
    expect(formatDate("2026-06-20")).toMatch(/Jun 20/);
  });
});

describe("todayIso", () => {
  it("uses the local calendar date, not UTC", () => {
    // 11:30pm on Dec 16 local time is Dec 16, whatever UTC says.
    expect(todayIso(new Date(2026, 11, 16, 23, 30))).toBe("2026-12-16");
    expect(todayIso(new Date(2026, 0, 5, 0, 5))).toBe("2026-01-05");
  });
});

describe("todayInZone", () => {
  it("uses the zone's date", () => {
    const now = new Date("2026-12-18T23:30:00Z");
    expect(todayInZone("Europe/Rome", now)).toBe("2026-12-19");
    expect(todayInZone("America/Los_Angeles", now)).toBe("2026-12-18");
    expect(todayInZone("Not/AZone", now)).toBe("2026-12-18");
  });
});
