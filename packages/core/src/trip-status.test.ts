import { describe, expect, it } from "vitest";
import {
  upcomingOrder,
  shiftTripDates,
  todayInZone,
  tripGroup,
  tripHasEnded,
} from "./trip-status";

describe("trip status", () => {
  // 2027-01-01 23:30 UTC: already Jan 2 in Tokyo, still Jan 1 in Rio.
  const now = new Date("2027-01-01T23:30:00Z");

  it("reads today's date in the trip's zone", () => {
    expect(todayInZone("Asia/Tokyo", now)).toBe("2027-01-02");
    expect(todayInZone("America/Sao_Paulo", now)).toBe("2027-01-01");
    expect(todayInZone("Not/AZone", now)).toBe("2027-01-01");
  });

  it("ends a trip only after its end date, where it ends", () => {
    expect(tripHasEnded("2027-01-01", "Asia/Tokyo", now)).toBe(true);
    expect(tripHasEnded("2027-01-01", "America/Sao_Paulo", now)).toBe(false);
  });

  it("groups drafts, upcoming and past trips", () => {
    expect(
      tripGroup(
        { endDate: "2026-01-01", hasItinerary: false, timeZone: "UTC" },
        now,
      ),
    ).toBe("draft");
    expect(
      tripGroup(
        { endDate: "2026-12-20", hasItinerary: true, timeZone: "UTC" },
        now,
      ),
    ).toBe("past");
    expect(
      tripGroup(
        { endDate: "2027-01-05", hasItinerary: true, timeZone: "UTC" },
        now,
      ),
    ).toBe("upcoming");
  });

  it("keeps a duplicated trip's length", () => {
    expect(
      shiftTripDates(
        { startDate: "2026-12-17", endDate: "2027-01-01" },
        "2027-03-30",
      ),
    ).toEqual({
      startDate: "2027-03-30",
      endDate: "2027-04-14",
    });
  });
});

describe("upcomingOrder", () => {
  it("lists confirmed trips first, each part soonest first", () => {
    const trips = [
      { id: "a", status: "planning", startDate: "2027-01-01" },
      { id: "b", status: "confirmed", startDate: "2027-03-01" },
      { id: "c", status: "confirmed", startDate: "2027-02-01" },
      { id: "d", status: "draft", startDate: "2026-12-30" },
    ];
    expect(upcomingOrder(trips).map((t) => t.id)).toEqual(["c", "b", "d", "a"]);
  });
});
