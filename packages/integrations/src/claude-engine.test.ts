import { afterEach, describe, expect, it } from "vitest";
import { buildItineraryPrompt } from "@via/core/itinerary/prompt";
import { DEFAULT_PREFS } from "@via/core/constants";
import type { ExperienceContext, TripInput } from "@via/core/types";
import { extractJsonArray, maxTokensFor, modelFor, systemBlocks, thinkingParamsFor } from "./claude-engine";
import { itineraryCacheKey } from "./cache";

const trip: TripInput = {
  startDate: "2027-05-10",
  endDate: "2027-05-16",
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
};
const place = (name: string, city: string): ExperienceContext => ({
  id: name, name, city, country_code: "IT", category: "food", cost_usd: 20, hours: 2, popularity: 8, lat: 0, lng: 0, description: "",
});
const places = [place("Trattoria", "Rome"), place("Gelato Walk", "Florence"), place("Market", "Rome")];

describe("model choice", () => {
  afterEach(() => {
    delete process.env.ANTHROPIC_MODEL_FULL;
    delete process.env.ANTHROPIC_MODEL_DAY;
  });

  it("uses Sonnet for full trips and Haiku for day redos by default", () => {
    expect(modelFor("full")).toBe("claude-sonnet-5-5");
    expect(modelFor("day")).toBe("claude-haiku-5-5");
    process.env.ANTHROPIC_MODEL_FULL = "claude-haiku-5-5";
    expect(modelFor("full")).toBe("claude-haiku-5-5");
  });

  it("turns thinking off in the way each model accepts", () => {
    expect(thinkingParamsFor("claude-haiku-5-5")).toEqual({ thinking: { type: "disabled" } });
    expect(thinkingParamsFor("claude-sonnet-5-5")).toEqual({ thinking: { type: "between_tools" } });
    expect(thinkingParamsFor("claude-opus-5-5")).toEqual({});
  });

  it("scales the output budget with trip length, up to the cap", () => {
    expect(maxTokensFor(5, 16000)).toBe(5500);
    expect(maxTokensFor(30, 16000)).toBe(16000);
  });
});

describe("prompt caching structure", () => {
  it("keeps everything trip-specific out of the cached system blocks", () => {
    const a = buildItineraryPrompt({ trip, prefs: DEFAULT_PREFS }, places, [], { plan: "ROUTE: Rome (6 days)" });
    const b = buildItineraryPrompt(
      { trip: { ...trip, startDate: "2027-09-01", endDate: "2027-09-05", budget: 400 }, prefs: { ...DEFAULT_PREFS, food: 10 } },
      [...places].reverse(),
      [],
      { plan: "ROUTE: Florence (4 days)" },
    );
    expect(a.instructions).toBe(b.instructions);
    expect(a.catalog).toBe(b.catalog);
    expect(a.user).not.toBe(b.user);
    expect(a.catalog).not.toContain("2027");

    const blocks = systemBlocks(a);
    expect(blocks).toHaveLength(2);
    expect(blocks.every((x) => x.cache_control?.type === "ephemeral")).toBe(true);
  });

  it("puts the validation error in the user message only", () => {
    const retry = buildItineraryPrompt({ trip, prefs: DEFAULT_PREFS }, places, [], { validationError: "day 3: date must be YYYY-MM-DD" });
    expect(retry.user).toContain("failed validation");
    expect(retry.instructions).not.toContain("failed validation");
  });
});

describe("itineraryCacheKey", () => {
  it("changes with the model or any prompt part, and only then", () => {
    const k = itineraryCacheKey("claude-sonnet-5-5", ["i", "c", "u"]);
    expect(itineraryCacheKey("claude-sonnet-5-5", ["i", "c", "u"])).toBe(k);
    expect(itineraryCacheKey("claude-haiku-5-5", ["i", "c", "u"])).not.toBe(k);
    expect(itineraryCacheKey("claude-sonnet-5-5", ["i", "c", "u2"])).not.toBe(k);
    // Part boundaries matter: "ab"+"c" is not "a"+"bc".
    expect(itineraryCacheKey("m", ["ab", "c"])).not.toBe(itineraryCacheKey("m", ["a", "bc"]));
    expect(k.startsWith("via:itin:v1:")).toBe(true);
  });
});

describe("extractJsonArray", () => {
  it("reads a JSON array even inside a code fence", () => {
    expect(extractJsonArray('```json\n[{"a":1}]\n```')).toEqual([{ a: 1 }]);
    expect(() => extractJsonArray("no json here")).toThrow();
  });
});
