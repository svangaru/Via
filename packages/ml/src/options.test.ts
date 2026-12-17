import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS } from "@via/core/constants";
import type { ExperienceContext, TripInput } from "@via/core/types";
import { baseCount, planCard, planOptions, storablePlan } from "./options";
import { planForPrompt, type PlanInput } from "./planner";

/** Five made-up cities a few hours apart, four places each. */
const CITIES: [string, number, number][] = [
  ["Alpha", 41.9, 12.5],
  ["Beta", 43.77, 11.25],
  ["Gamma", 45.46, 9.19],
  ["Delta", 45.44, 12.33],
  ["Epsilon", 40.85, 14.27],
];

const PLACES: ExperienceContext[] = CITIES.flatMap(([city, lat, lng], ci) =>
  [0, 1, 2, 3].map((i) => ({
    id: `${city}-${i}`,
    name: `${city} place ${i}`,
    city,
    country_code: "IT",
    category: i === 3 ? "food" : "cultural",
    cost_usd: 20,
    hours: 2.5,
    popularity: 9.5 - ci * 0.2 - i * 0.1,
    lat: lat + i * 0.005,
    lng: lng + i * 0.005,
    description: `About ${city} ${i}.`,
    ...(i === 3 ? { best_time_of_day: ["evening"] } : {}),
  })),
);

function input(t: Partial<TripInput> = {}, pace = 5): PlanInput {
  const trip: TripInput = {
    startDate: "2027-05-10",
    endDate: "2027-05-20",
    startCity: "Alpha",
    endCity: "",
    returnTrip: true,
    groupSize: 2,
    groupType: "Couple",
    dietary: [],
    mobility: false,
    budget: 150,
    countries: ["IT"],
    originAirport: "JFK",
    arrivalAirport: "FCO",
    flightCode: "",
    arrivalTime: "Morning",
    departureTime: "Afternoon",
    ...t,
  };
  return { trip, prefs: { ...DEFAULT_PREFS, pace }, experiences: PLACES, events: [] };
}

describe("planOptions", () => {
  it("builds three plans that differ in a city or in days per city", () => {
    const options = planOptions(input());
    expect(options).toHaveLength(3);
    expect(options.map((o) => o.variant)).toEqual(["balanced", "fewer", "more"]);
    expect(new Set(options.map((o) => o.plan.signature)).size).toBe(3);
  });

  it("gives the fewer plan no more bases than balanced, and the more plan no fewer", () => {
    const [balanced, fewer, more] = planOptions(input());
    expect(baseCount(fewer.plan)).toBeLessThanOrEqual(baseCount(balanced.plan));
    expect(baseCount(more.plan)).toBeGreaterThanOrEqual(baseCount(balanced.plan));
  });

  it("keeps every plan to the trip's dates, start and return", () => {
    for (const { plan } of planOptions(input())) {
      expect(plan.days).toHaveLength(plan.totalDays);
      expect(plan.stops[0].city).toBe("Alpha");
      expect(plan.stops[plan.stops.length - 1].city).toBe("Alpha");
    }
  });

  it("never repeats a plan the traveler turned down", () => {
    const first = planOptions(input());
    const second = planOptions(
      input(),
      first.map((o) => o.plan.signature),
    );
    expect(second.length).toBeGreaterThan(0);
    for (const o of second) expect(first.map((f) => f.plan.signature)).not.toContain(o.plan.signature);
  });

  it("returns a single plan when only one route exists", () => {
    const options = planOptions(input({ startDate: "2027-05-10", endDate: "2027-05-11" }));
    expect(options.length).toBeGreaterThanOrEqual(1);
    expect(new Set(options.map((o) => o.plan.signature)).size).toBe(options.length);
  });

  it("is deterministic", () => {
    const a = planOptions(input()).map((o) => planForPrompt(o.plan));
    const b = planOptions(input()).map((o) => planForPrompt(o.plan));
    expect(a).toEqual(b);
  });
});

describe("planCard", () => {
  it("sums nights to the trip's nights and lists highlights from each stop", () => {
    const [{ plan }] = planOptions(input());
    const card = planCard(plan, { ...DEFAULT_PREFS });
    expect(card.stops.reduce((n, s) => n + s.nights, 0)).toBe(plan.totalDays - 1);
    expect(card.stops[0].highlights.length).toBeGreaterThan(0);
    expect(card.estCostUsd).toBeGreaterThan(0);
    expect(card.moves).toBe(plan.stops.length - 1);
  });

  it("stores a plan without the scored catalog and still prompts the same", () => {
    const [{ plan }] = planOptions(input());
    const stored = JSON.parse(JSON.stringify(storablePlan(plan)));
    expect(stored.shortlist).toEqual([]);
    expect(planForPrompt(stored)).toEqual(planForPrompt(plan));
  });
});
