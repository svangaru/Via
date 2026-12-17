import { describe, it, expect } from "vitest";
import { scorePlace, scorePlaces } from "./scoring";
import { DEFAULT_PREFS } from "@via/core/constants";
import type { ExperienceContext, TripInput } from "@via/core/types";

const place = (o: Partial<ExperienceContext> = {}): ExperienceContext => ({
  id: "p1",
  name: "Pasta Class",
  city: "Rome",
  category: "food",
  cost_usd: 50,
  hours: 2,
  popularity: 8,
  lat: 41.9,
  lng: 12.5,
  description: "",
  ...o,
});

const trip = (o: Partial<TripInput> = {}): TripInput => ({
  startDate: "2027-06-10",
  endDate: "2027-06-16",
  startCity: "Rome",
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
  ...o,
});

describe("scorePlace", () => {
  it("follows the category's slider", () => {
    const high = scorePlace(place(), { ...DEFAULT_PREFS, food: 10 }, trip())!;
    const low = scorePlace(place(), { ...DEFAULT_PREFS, food: 1 }, trip())!;
    expect(high).toBeGreaterThan(low);
  });

  it("pushes a slider at 0 right down", () => {
    const zero = scorePlace(place(), { ...DEFAULT_PREFS, food: 0 }, trip())!;
    const one = scorePlace(place(), { ...DEFAULT_PREFS, food: 1 }, trip())!;
    expect(zero).toBeLessThan(one / 2);
  });

  it("penalises cost for budget-sensitive travelers", () => {
    const prefs = { ...DEFAULT_PREFS, minCost: 10 };
    expect(scorePlace(place({ cost_usd: 10 }), prefs, trip())!).toBeGreaterThan(scorePlace(place({ cost_usd: 190 }), prefs, trip())!);
  });

  it("keeps out-of-season places but scores them lower", () => {
    const inSeason = scorePlace(place({ best_months: [6] }), DEFAULT_PREFS, trip())!;
    const outOfSeason = scorePlace(place({ best_months: [12] }), DEFAULT_PREFS, trip())!;
    expect(outOfSeason).toBeGreaterThan(0);
    expect(outOfSeason).toBeLessThan(inSeason);
  });

  it("favours hidden gems when discovery is high and icons when it is low", () => {
    const gem = place({ tags: ["hidden-gem"] });
    const icon = place({ tags: ["iconic"] });
    const explorer = { ...DEFAULT_PREFS, local: 9 };
    const sightseer = { ...DEFAULT_PREFS, local: 1 };
    expect(scorePlace(gem, explorer, trip())!).toBeGreaterThan(scorePlace(icon, explorer, trip())!);
    expect(scorePlace(icon, sightseer, trip())!).toBeGreaterThan(scorePlace(gem, sightseer, trip())!);
  });

  it("drops places unsuitable for kids or mobility needs", () => {
    expect(scorePlace(place({ kid_friendly: false }), DEFAULT_PREFS, trip({ groupType: "Family with kids" }))).toBeNull();
    expect(scorePlace(place({ effort: "strenuous" }), DEFAULT_PREFS, trip({ mobility: true }))).toBeNull();
    expect(scorePlace(place({ wheelchair_accessible: false }), DEFAULT_PREFS, trip({ mobility: true }))).toBeNull();
  });
});

describe("scorePlaces", () => {
  it("sorts best first and leaves out dropped places", () => {
    const out = scorePlaces(
      [place({ id: "a", name: "A", popularity: 6 }), place({ id: "b", name: "B", popularity: 9.5 }), place({ id: "c", name: "C", kid_friendly: false })],
      DEFAULT_PREFS,
      trip({ groupType: "Family" }),
    );
    expect(out.map((p) => p.name)).toEqual(["B", "A"]);
  });
});
