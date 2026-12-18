import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS } from "@via/core/constants";
import { itinerarySchema } from "@via/core/itinerary/schema";
import type { ExperienceContext, TripInput } from "@via/core/types";
import { estimateLeg, planForPrompt, planToItinerary, planTrip, usualStay, type PlanInput } from "./planner";

/** A small made-up country: Alpha and Beta close together, Gamma far away. */
function place(
  id: string,
  city: string,
  lat: number,
  lng: number,
  extra: Partial<ExperienceContext> = {},
): ExperienceContext {
  return {
    id,
    name: `${city} ${id}`,
    city,
    country_code: "IT",
    category: "cultural",
    cost_usd: 20,
    hours: 2.5,
    popularity: 8.5,
    lat,
    lng,
    description: `About ${id}.`,
    ...extra,
  };
}

const PLACES: ExperienceContext[] = [
  place("a1", "Alpha", 41.9, 12.5, { popularity: 9.5 }),
  place("a2", "Alpha", 41.91, 12.48, { popularity: 9.2 }),
  place("a3", "Alpha", 41.89, 12.47, { category: "food", best_time_of_day: ["evening"] }),
  place("a4", "Alpha", 41.9, 12.49, { category: "nightlife" }),
  place("a5", "Alpha", 41.88, 12.5, { kid_friendly: false, popularity: 9.9 }),
  place("b1", "Beta", 43.77, 11.25, { popularity: 9.4 }),
  place("b2", "Beta", 43.76, 11.26, { category: "nature", hours: 6 }),
  place("b3", "Beta", 43.78, 11.24, { category: "food", best_time_of_day: ["evening"] }),
  place("c1", "Gamma", 45.46, 9.19, { popularity: 9 }),
  place("c2", "Gamma", 45.47, 9.18),
];

function trip(overrides: Partial<TripInput> = {}): TripInput {
  return {
    startDate: "2027-05-10",
    endDate: "2027-05-16",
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
    ...overrides,
  };
}

function input(t: Partial<TripInput> = {}, prefs: Partial<typeof DEFAULT_PREFS> = {}): PlanInput {
  return { trip: trip(t), prefs: { ...DEFAULT_PREFS, ...prefs }, experiences: PLACES, events: [] };
}

const slotsOf = (plan: ReturnType<typeof planTrip>) =>
  plan.days.flatMap((d) => (["morning", "afternoon", "evening"] as const).map((s) => ({ day: d, slot: s, planned: d.slots[s] })));

describe("planTrip", () => {
  it("plans one day per trip date, in order, from arrival to departure", () => {
    const plan = planTrip(input());
    expect(plan.days).toHaveLength(7);
    expect(plan.days.map((d) => d.date)).toEqual([
      "2027-05-10", "2027-05-11", "2027-05-12", "2027-05-13", "2027-05-14", "2027-05-15", "2027-05-16",
    ]);
    expect(plan.days[0].kind).toBe("arrival");
    expect(plan.days[6].kind).toBe("departure");
    expect(plan.stops.reduce((n, s) => n + s.days, 0)).toBe(7);
  });

  it("starts in the start city and, on a return trip, ends there", () => {
    const plan = planTrip(input());
    expect(plan.days[0].city).toBe("Alpha");
    expect(plan.days[6].city).toBe("Alpha");
  });

  it("ends in the chosen end city on a one-way trip", () => {
    const plan = planTrip(input({ returnTrip: false, endCity: "Beta" }));
    expect(plan.days[plan.days.length - 1].city).toBe("Beta");
  });

  it("uses each place at most once", () => {
    const plan = planTrip(input());
    const ids = slotsOf(plan)
      .filter((s) => s.planned.place && !s.planned.continued)
      .map((s) => s.planned.place!.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts only evening places in the evening and never nightlife in the day", () => {
    const plan = planTrip(input({}, { nightlife: 10, food: 10 }));
    for (const { slot, planned } of slotsOf(plan)) {
      if (!planned.place) continue;
      if (slot !== "evening") expect(planned.place.category).not.toBe("nightlife");
      if (slot === "evening") {
        const p = planned.place;
        const evening = (p.best_time_of_day ?? []).some((t) => t === "evening" || t === "night") || ["food", "nightlife"].includes(p.category);
        expect(evening).toBe(true);
      }
    }
  });

  it("plans nothing on an evening-arrival day except the arrival", () => {
    const plan = planTrip(input({ arrivalTime: "Evening" }));
    const day1 = plan.days[0];
    expect(day1.slots.morning.place ?? day1.slots.afternoon.place ?? day1.slots.evening.place).toBeNull();
    expect(day1.slots.evening.note).toMatch(/check in/i);
  });

  it("plans nothing after the flight home", () => {
    const plan = planTrip(input({ departureTime: "Morning" }));
    const last = plan.days[plan.days.length - 1];
    expect(last.slots.afternoon.note).toBe("On your way home");
    expect(last.slots.evening.note).toBe("On your way home");
  });

  it("leaves out places that aren't suitable for kids on a family trip", () => {
    const plan = planTrip(input({ groupType: "Family with kids" }));
    expect(slotsOf(plan).some((s) => s.planned.place?.id === "a5")).toBe(false);
    expect(plan.shortlist.some((p) => p.id === "a5")).toBe(false);
  });

  it("keeps a short trip in one region instead of crossing the country", () => {
    const plan = planTrip(input({ startDate: "2027-05-10", endDate: "2027-05-13" }));
    expect(plan.stops.map((s) => s.city)).not.toContain("Gamma");
  });

  it("never plans flights for someone who avoids them", () => {
    const leg = estimateLeg(
      { city: "Alpha", countryCode: "IT", lat: 38.1, lng: 13.36 },
      { city: "Gamma", countryCode: "IT", lat: 45.46, lng: 9.19 },
      { ...DEFAULT_PREFS, minFlights: 9 },
    );
    expect(leg.mode).not.toMatch(/flight/);
    const flyer = estimateLeg(
      { city: "Alpha", countryCode: "IT", lat: 38.1, lng: 13.36 },
      { city: "Gamma", countryCode: "IT", lat: 45.46, lng: 9.19 },
      { ...DEFAULT_PREFS, minFlights: 2 },
    );
    expect(flyer.mode).toMatch(/flight/);
  });

  it("is deterministic", () => {
    expect(planForPrompt(planTrip(input()))).toEqual(planForPrompt(planTrip(input())));
  });

  it("leaves out places the group voted down and favours ones it voted up", () => {
    const names = (plan: ReturnType<typeof planTrip>) => slotsOf(plan).flatMap((s) => (s.planned.place ? [s.planned.place.name] : []));
    const before = names(planTrip(input()));
    const dropped = before[0];
    const after = planTrip({ ...input(), votes: new Map([[dropped, -1]]) });
    expect(names(after)).not.toContain(dropped);
    expect(after.shortlist.map((p) => p.name)).not.toContain(dropped);
    const plain = planTrip(input()).shortlist.find((p) => p.name === "Gamma c2")!.score;
    const liked = planTrip({ ...input(), votes: new Map([["Gamma c2", 2]]) }).shortlist.find((p) => p.name === "Gamma c2")!.score;
    expect(liked).toBeCloseTo(Math.min(100, plain + 16));
  });

  it("notes when the start city has no places", () => {
    const plan = planTrip(input({ startCity: "Nowhere" }));
    expect(plan.notes.join(" ")).toMatch(/Nowhere/);
    expect(plan.days).toHaveLength(7);
  });
});

describe("planToItinerary", () => {
  it("renders a valid itinerary whose daily totals add up", () => {
    const prefs = { ...DEFAULT_PREFS };
    const itinerary = planToItinerary(planTrip(input()), prefs);
    expect(() => itinerarySchema.parse(itinerary)).not.toThrow();
    for (const d of itinerary) {
      const sum =
        d.morning.cost_usd + d.afternoon.cost_usd + d.evening.cost_usd + d.accommodation.est_cost_per_night_usd + (d.transport_from_previous?.cost_usd ?? 0);
      expect(d.daily_total_cost_usd).toBe(sum);
    }
    expect(itinerary[itinerary.length - 1].accommodation.est_cost_per_night_usd).toBe(0);
  });
});

describe("city stay data", () => {
  it("uses each city's typical stay, shifted a day by pace, never below its minimum", () => {
    expect(usualStay({ city: "Rome", countryCode: "IT" }, 5)).toBe(3);
    expect(usualStay({ city: "Rome", countryCode: "IT" }, 2)).toBe(4);
    expect(usualStay({ city: "Rome", countryCode: "IT" }, 9)).toBe(2);
    expect(usualStay({ city: "Siena", countryCode: "IT" }, 9)).toBe(1);
    expect(usualStay({ city: "São Paulo", countryCode: "br" }, 5)).toBe(2);
  });

  it("falls back to the pace default for cities without data", () => {
    expect(usualStay({ city: "Alpha", countryCode: "IT" }, 2)).toBe(4);
    expect(usualStay({ city: "Alpha", countryCode: "IT" }, 5)).toBe(3);
    expect(usualStay({ city: "Alpha", countryCode: "IT" }, 8)).toBe(2);
  });
});

describe("estimateLeg", () => {
  const prefs = { ...DEFAULT_PREFS };
  const istanbul = { city: "Istanbul", countryCode: "TR", lat: 41.01, lng: 28.98 };
  const goreme = { city: "Göreme", countryCode: "TR", lat: 38.64, lng: 34.83 };

  it("flies when the ground trip would take over six hours", () => {
    expect(estimateLeg(istanbul, goreme, prefs).mode).toBe("flight");
  });

  it("stays on the ground for travelers who avoid flying", () => {
    expect(estimateLeg(istanbul, goreme, { ...prefs, minFlights: 9 }).mode).not.toContain("flight");
  });
});

describe("group trips with different flights (phase 5.6)", () => {
  const travelers: NonNullable<TripInput["travelers"]> = [
    { userId: "1", name: "Sam", arrivalTime: "Morning", departureTime: "Evening" },
    { userId: "2", name: "Priya", arrivalTime: "Evening", departureTime: "Morning" },
    { userId: "3", name: "Lee", arrivalTime: "Afternoon", departureTime: null },
  ];

  it("plans day 1 after the last person lands, with a light morning for early arrivers", () => {
    const plan = planTrip(input({ travelers }));
    const day1 = plan.days[0];
    // Priya lands in the evening: no group places on day 1.
    expect(["morning", "afternoon", "evening"].every((s) => !day1.slots[s as "morning"].place)).toBe(true);
    expect(day1.slots.afternoon.note).toBe("Sam is in already: a light afternoon near your stay, then everyone meets for dinner");
    expect(day1.slots.evening.note).toBe("Priya lands last at FCO: check in and meet up");
    // Nobody has landed by the morning.
    expect(day1.slots.morning.note).not.toMatch(/in already/);
  });

  it("names everyone already there", () => {
    const plan = planTrip(input({ travelers: travelers.map((t) => (t.name === "Priya" ? { ...t, arrivalTime: "Late night" as const } : t)) }));
    expect(plan.days[0].slots.evening.note).toBe("Sam and Lee are in already: a light evening near your stay, then everyone meets for dinner");
  });

  it("ends the last day before the first departure, with free time for late leavers", () => {
    const plan = planTrip(input({ travelers }));
    const last = plan.days[plan.days.length - 1];
    expect(last.slots.morning.place).toBeNull();
    // Priya flies in the morning; Sam (evening) and Lee (trip's own: afternoon) stay on.
    expect(last.slots.morning.note).toBe("Priya heads to the airport. Sam and Lee: a free morning in Alpha before your flights");
    expect(last.slots.afternoon.note).toBe("Sam: a free afternoon in Alpha before your flight");
  });

  it("matches the single-traveler plan when everyone shares the trip's times", () => {
    const same = planTrip(input({ travelers: [{ userId: "1", name: "Sam", arrivalTime: null, departureTime: null }] }));
    const solo = planTrip(input());
    expect(planForPrompt(same)).toBe(planForPrompt(solo));
  });

  it("still renders a valid itinerary", () => {
    const plan = planTrip(input({ travelers }));
    expect(itinerarySchema.safeParse(planToItinerary(plan, { ...DEFAULT_PREFS })).success).toBe(true);
  });
});
