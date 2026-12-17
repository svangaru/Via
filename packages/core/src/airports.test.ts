import { describe, expect, it } from "vitest";
import { ARRIVAL_AIRPORTS, airportsFor, findAirport } from "./airports";
import { GLOBE_COUNTRIES } from "./constants";
import { CITY_STAYS } from "./stays";

describe("arrival airports", () => {
  const live = GLOBE_COUNTRIES.filter((c) => c.active).map((c) => c.code);

  it("covers every live country with valid, unique codes", () => {
    const seen = new Set<string>();
    for (const code of live) {
      expect(ARRIVAL_AIRPORTS[code]?.length, code).toBeGreaterThan(0);
      for (const ap of ARRIVAL_AIRPORTS[code]) {
        expect(ap.code).toMatch(/^[A-Z]{3}$/);
        expect(seen.has(ap.code), ap.code).toBe(false);
        seen.add(ap.code);
      }
    }
  });

  it("points every airport at a seeded city", () => {
    for (const [cc, list] of Object.entries(ARRIVAL_AIRPORTS)) {
      for (const ap of list)
        expect(
          CITY_STAYS[cc]?.[ap.city],
          `${cc} ${ap.code} → ${ap.city}`,
        ).toBeDefined();
    }
  });

  it("lists airports in trip order and finds by code", () => {
    expect(airportsFor(["br", "pt"]).map((g) => g.country)).toEqual([
      "BR",
      "PT",
    ]);
    expect(findAirport("GRU")).toMatchObject({
      country: "BR",
      city: "São Paulo",
    });
  });
});
