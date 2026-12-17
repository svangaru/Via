import { describe, expect, it } from "vitest";
import { tripInputSchema } from "./schemas";
import { addDays, todayIso } from "../dates";

const start = addDays(todayIso(), 10);
const base = {
  startDate: start,
  endDate: addDays(start, 6),
  startCity: "Rome",
  groupSize: 2,
  groupType: "Friends",
  budget: 150,
  countries: ["IT"],
  originAirport: "JFK",
  arrivalAirport: "FCO",
};

describe("tripInputSchema", () => {
  it("accepts a trip with both airports", () => {
    expect(tripInputSchema.safeParse(base).success).toBe(true);
  });

  it("requires both airports", () => {
    expect(tripInputSchema.safeParse({ ...base, originAirport: "" }).success).toBe(false);
    const noArrival: Partial<typeof base> = { ...base };
    delete noArrival.arrivalAirport;
    expect(tripInputSchema.safeParse(noArrival).success).toBe(false);
  });

  it("only accepts 3-letter codes, normalising case and spaces", () => {
    expect(tripInputSchema.safeParse({ ...base, originAirport: "JFKX" }).success).toBe(false);
    expect(tripInputSchema.safeParse({ ...base, originAirport: "J1K" }).success).toBe(false);
    const parsed = tripInputSchema.parse({ ...base, originAirport: " jfk " });
    expect(parsed.originAirport).toBe("JFK");
  });

  it("rejects a start date in the past", () => {
    const past = addDays(todayIso(), -5);
    expect(tripInputSchema.safeParse({ ...base, startDate: past, endDate: addDays(past, 6) }).success).toBe(false);
  });

  it("accepts a trip starting today", () => {
    const today = todayIso();
    expect(tripInputSchema.safeParse({ ...base, startDate: today, endDate: addDays(today, 6) }).success).toBe(true);
  });

  it("rejects an end date before the start", () => {
    expect(tripInputSchema.safeParse({ ...base, endDate: addDays(start, -1) }).success).toBe(false);
  });
});
