import { describe, expect, it } from "vitest";
import { cityStay } from "@via/core/stays";
import { CATEGORY_TO_PREF } from "@via/core/constants";
import { countrySeeds } from "../countries";
import { MORE_DETAILS, MORE_EXPERIENCES } from "../countries/more";
import { DETAILS, EXTRA_EXPERIENCES } from "./details";
import { FESTIVALS } from "./festivals";
import { upcomingOccurrences } from "@via/core/festivals";

const all = countrySeeds.map((c) => ({
  code: c.code,
  places: [...c.experiences, ...(EXTRA_EXPERIENCES[c.code] ?? []), ...(MORE_EXPERIENCES[c.code] ?? [])],
}));

describe("seed data", () => {
  it("has unique place names across all countries (itineraries match places by name)", () => {
    const names = all.flatMap((c) => c.places.map((p) => p.name));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it("gives every city stay data (packages/core/src/stays.ts)", () => {
    const missing = all.flatMap((c) => [...new Set(c.places.map((p) => p.city))].filter((city) => !cityStay(c.code, city)).map((city) => `${c.code} ${city}`));
    expect(missing).toEqual([]);
  });

  it("uses categories the sliders know", () => {
    const unknown = all.flatMap((c) => c.places.filter((p) => !(p.category in CATEGORY_TO_PREF) && p.category !== "skiing").map((p) => `${p.name}: ${p.category}`));
    expect(unknown).toEqual([]);
  });

  it("keeps each place within 120 km of its city's other places", () => {
    const far: string[] = [];
    for (const c of all) {
      for (const city of new Set(c.places.map((p) => p.city))) {
        const pts = c.places.filter((p) => p.city === city);
        const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
        const lat = mid(pts.map((p) => p.lat));
        const lng = mid(pts.map((p) => p.lng));
        for (const p of pts) {
          const km = Math.hypot(p.lat - lat, (p.lng - lng) * Math.cos((lat * Math.PI) / 180)) * 111;
          if (km > 120) far.push(`${p.name} (${Math.round(km)} km from ${city})`);
        }
      }
    }
    expect(far).toEqual([]);
  });

  it("only has booking details for places that exist", () => {
    const names = new Set(all.flatMap((c) => c.places.map((p) => p.name)));
    const orphans = [...Object.keys(DETAILS), ...Object.keys(MORE_DETAILS)].filter((n) => !names.has(n));
    expect(orphans).toEqual([]);
  });
});

describe("festival calendar", () => {
  it("only uses cities that have places, with no semicolons, and dates for the coming year", () => {
    const cities = new Map(all.map((c) => [c.code, new Set(c.places.map((p) => p.city))]));
    const problems: string[] = [];
    for (const [code, festivals] of Object.entries(FESTIVALS)) {
      for (const f of festivals) {
        if (!cities.get(code)?.has(f.city)) problems.push(`${code} ${f.name}: no places in ${f.city}`);
        if (f.desc.includes(";") || f.name.includes(";")) problems.push(`${f.name}: semicolon`);
        if (!upcomingOccurrences(f.rule, "2027-01-01", 1).length && f.rule.kind !== "dates")
          problems.push(`${f.name}: no 2027 date`);
      }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(FESTIVALS).sort()).toEqual(all.map((c) => c.code).sort());
  });
});
