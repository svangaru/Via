import { describe, it, expect } from "vitest";
import { addDays, daysBetween, dateOverlaps, formatDate, todayDay, todayInZone, todayIso } from "./dates";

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

describe("todayDay (phase 5.7)", () => {
  const days = [
    { day_number: 1, date: "2027-04-10" },
    { day_number: 2, date: "2027-04-11" },
    { day_number: 3, date: "2027-04-12" },
  ];
  const tokyo = { 1: "Asia/Tokyo", 2: "Asia/Tokyo", 3: "Asia/Tokyo" };
  const mexico = { 1: "America/Mexico_City", 2: "America/Mexico_City", 3: "America/Mexico_City" };

  it("is null the evening before the trip starts, in the trip's zone", () => {
    // 23:30 on Apr 9 in Tokyo is 14:30 UTC on Apr 9.
    expect(todayDay(days, tokyo, new Date("2027-04-09T14:30:00Z"))).toBeNull();
  });
  it("picks the first day once it is the first day in Tokyo, though UTC is still the day before", () => {
    // 00:30 on Apr 10 in Tokyo is 15:30 UTC on Apr 9.
    expect(todayDay(days, tokyo, new Date("2027-04-09T15:30:00Z"))?.day_number).toBe(1);
  });
  it("picks the last day late in its evening, though UTC has moved on", () => {
    // 22:00 on Apr 12 in Mexico City is 04:00 UTC on Apr 13.
    expect(todayDay(days, mexico, new Date("2027-04-13T04:00:00Z"))?.day_number).toBe(3);
  });
  it("is null once the last day is over", () => {
    expect(todayDay(days, mexico, new Date("2027-04-13T07:00:00Z"))).toBeNull();
  });
  it("uses each day's own zone on a trip across zones", () => {
    const mixed = { 1: "Asia/Tokyo", 2: "Asia/Tokyo", 3: "Pacific/Honolulu" };
    // 08:00 Apr 12 in Honolulu is 18:00 UTC Apr 12 (Apr 13 in Tokyo).
    expect(todayDay(days, mixed, new Date("2027-04-12T18:00:00Z"))?.day_number).toBe(3);
  });
});
