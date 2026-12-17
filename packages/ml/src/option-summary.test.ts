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

  it("drops route-number openers", () => {
    expect(parseSummaries('["Route 1 is the only one with Pamukkale", "Route 2: one base", "This route stays put"]', 3)).toEqual([
      "The only one with Pamukkale",
      "One base",
      "Stays put",
    ]);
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
    expect(a).toBe("Fewest moves: 2 bases, longest in Rome; least time travelling");
    expect(b).toMatch(/^3 bases/);
    expect(c).toBe("Most ground covered: 4 bases; the only one with Bologna");
  });

  it("handles a single card", () => {
    expect(fallbackSummaries([card([stop("Rome", 7)])])).toEqual(["One base, 7 nights in Rome"]);
  });
});

describe("summaryPrompt", () => {
  it("lists every route's facts and asks for a JSON array", () => {
    const p = summaryPrompt([fewer, balanced, more]);
    expect(p).toContain("Route 3: Rome -> Florence -> Bologna -> Venice");
    expect(p).toContain("Colosseum");
    expect(p).toContain("JSON array of 3 strings");
  });
});
