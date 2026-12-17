import { describe, expect, it } from "vitest";
import { enrichExperience, modesFor, monthsFrom, priceLevelFor, timezoneFor } from "./enrich";
import type { ExperienceSeed } from "./types";

const base: ExperienceSeed = { category: "food", name: "Test", city: "Rome", lat: 0, lng: 0, cost: 30, hours: 2, pop: 8.8, desc: "" };

describe("seed enrichment", () => {
  it("buckets price per person", () => {
    expect([0, 14, 15, 50, 51, 120, 121].map(priceLevelFor)).toEqual([
      "budget", "budget", "moderate", "moderate", "expensive", "expensive", "luxury",
    ]);
  });

  it("uses city zones where a country spans several", () => {
    expect(timezoneFor("BR", "Manaus")).toBe("America/Manaus");
    expect(timezoneFor("BR", "Rio de Janeiro")).toBe("America/Sao_Paulo");
    expect(timezoneFor("IT", "Rome")).toBe("Europe/Rome");
  });

  it("marks adult-only places and long hikes", () => {
    const bar = enrichExperience("IT", { ...base, category: "nightlife", name: "Rooftop Bars" });
    expect(bar.kidFriendly).toBe(false);
    expect(bar.groupFit).not.toContain("family");
    const hike = enrichExperience("IT", { ...base, category: "hike", hours: 5 });
    expect(hike.effort).toBe("strenuous");
    expect(hike.setting).toBe("outdoor");
  });

  it("applies hand-written booking details", () => {
    const e = enrichExperience("IT", { ...base, category: "cultural", name: "The Last Supper", city: "Milan" });
    expect(e.requiresBooking).toBe(true);
    expect(e.bookAheadDays).toBe(60);
    expect(e.bookingUrl).toMatch(/^https:\/\//);
    expect(e.tags).toContain("iconic");
  });

  it("leaves wheelchair access unknown unless checked", () => {
    expect(enrichExperience("IT", base).wheelchairAccessible).toBeNull();
  });
});

describe("modesFor", () => {
  it("derives modes from category and tags", () => {
    expect(modesFor("beach", ["romantic"])).toEqual(["relaxing", "romantic"]);
    expect(modesFor("cultural", ["photogenic"])).toEqual(["cultural", "photography"]);
    expect(modesFor("photography", [])).toEqual(["photography"]);
    expect(modesFor("skiing", [])).toEqual(["skiing"]);
    expect(modesFor("nightlife", ["iconic"])).toEqual([]);
  });
});

describe("monthsFrom", () => {
  it("turns month names into sorted month numbers", () => {
    expect(monthsFrom(["Dec", "Jan", "february", "Jan"])).toEqual([1, 2, 12]);
  });
  it("returns undefined when nothing parses, so defaults apply", () => {
    expect(monthsFrom(undefined)).toBeUndefined();
    expect(monthsFrom(["summer"])).toBeUndefined();
  });
});
