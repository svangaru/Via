import { describe, expect, it } from "vitest";
import type { PlanCard } from "./options";
import { fallbackSummaries, parseSummaries, summaryPrompt, SUMMARY_MAX_CHARS } from "./option-summary";

const stop = (city: string, nights: number, highlights: string[] = []) => ({
  city,
  countryCode: "IT",
  lat: 0,
  lng: 0,
  days: nights || 1,
  nights,
  highlights,
});

const card = (stops: ReturnType<typeof stop>[], over: Partial<PlanCard> = {}): PlanCard => ({
  stops,
  totalDays: 8,
  travelHours: 3,
  moves: stops.length - 1,
  places: 12,
  estCostUsd: 1500,
  ...over,
});

const fewer = card([stop("Rome", 5, ["Colosseum"]), stop("Florence", 2)], { travelHours: 1.6, estCostUsd: 1300 });
const balanced = card([stop("Rome", 3), stop("Florence", 3), stop("Venice", 1)], { travelHours: 4 });
const more = card([stop("Rome", 2), stop("Florence", 2), stop("Bologna", 1), stop("Venice", 2)], { travelHours: 6, estCostUsd: 1800 });

describe("parseSummaries", () => {
  it("reads a fenced JSON array with one line per card", () => {
    expect(parseSummaries('```json\n["A", " B  c ", "D"]\n```', 3)).toEqual(["A", "B c", "D"]);
  });

  it("puts keyed lines on the right cards whatever order they come in", () => {
    expect(parseSummaries('{"2": "B", "3": "C", "1": "A"}', 3)).toEqual(["A", "B", "C"]);
    expect(parseSummaries('{"1": "A", "3": "C"}', 3)).toBeNull();
  });

  it("drops route-number openers", () => {
    expect(parseSummaries('["Route 1 is the only one with Pamukkale", "Route 2: one city", "This route stays put"]', 3)).toEqual([
      "The only one with Pamukkale",
      "One city",
      "Stays put",
    ]);
  });

  it("turns colons and semicolons into commas", () => {
    expect(parseSummaries('["Two cities: Rome and Florence; slow pace"]', 1)).toEqual(["Two cities, Rome and Florence, slow pace"]);
  });

  it("rejects the wrong count, empty lines and non-arrays", () => {
    expect(parseSummaries('["A", "B"]', 3)).toBeNull();
    expect(parseSummaries('["A", "", "C"]', 3)).toBeNull();
    expect(parseSummaries("no json here", 1)).toBeNull();
    expect(parseSummaries("[oops", 1)).toBeNull();
  });

  it("trims overlong lines", () => {
    const [line] = parseSummaries(JSON.stringify(["x".repeat(300)]), 1)!;
    expect(line.length).toBe(SUMMARY_MAX_CHARS);
    expect(line.endsWith("…")).toBe(true);
  });
});

describe("fallbackSummaries", () => {
  it("says what each card has most or least of", () => {
    const [a, b, c] = fallbackSummaries([fewer, balanced, more]);
    expect(a).toBe("Fewest moves with 2 cities, longest in Rome, least time travelling");
    expect(b).toMatch(/^3 cities/);
    expect(c).toBe("Most ground covered with 4 cities, the only one with Bologna");
  });

  it("handles a single card", () => {
    expect(fallbackSummaries([card([stop("Rome", 7)])])).toEqual(["7 nights in Rome and nowhere else"]);
  });
});

describe("summaryPrompt", () => {
  it("lists every route's facts and asks for a JSON array", () => {
    const p = summaryPrompt([fewer, balanced, more]);
    expect(p).toContain("Route 3: Rome -> Florence -> Bologna -> Venice");
    expect(p).toContain("Colosseum");
    expect(p).toContain("all 3 routes");
    expect(p).toContain("8 days (7 nights)");
  });
});
