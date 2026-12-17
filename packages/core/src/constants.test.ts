import { describe, expect, it } from "vitest";
import { COUNTRY_CITIES, COUNTRY_FLAVOR, GLOBE_COUNTRIES } from "./constants";

describe("live countries", () => {
  const live = GLOBE_COUNTRIES.filter((c) => c.active).map((c) => c.code);

  it("are ten", () => {
    expect(live).toHaveLength(10);
  });

  it("each have cities and a flavor (see docs/add-country-runbook.md)", () => {
    for (const code of live) {
      expect(COUNTRY_CITIES[code]?.length, `${code} cities`).toBeGreaterThan(0);
      expect(COUNTRY_FLAVOR[code], `${code} flavor`).toBeDefined();
    }
  });

  it("leave no retired country behind", () => {
    for (const code of Object.keys(COUNTRY_CITIES)) expect(live, code).toContain(code);
  });
});
