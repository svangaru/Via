import { describe, expect, it } from "vitest";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { ExperienceContext } from "@via/core/types";
import {
  backupsForTrip,
  foodNearby,
  slotNow,
  localMinutes,
  markSkipped,
  moveSlot,
  moveTargets,
  putPlace,
  replanRestOfDay,
  slotAlternatives,
  suitsSlot,
  usedNames,
} from "./flex";
import type { ScoredPlace } from "./scoring";

const place = (name: string, over: Partial<ExperienceContext> = {}): ExperienceContext => ({
  id: name,
  name,
  city: "Rome",
  category: "cultural",
  cost_usd: 20,
  hours: 2,
  popularity: 7,
  lat: 41.9,
  lng: 12.5,
  description: `${name} description`,
  ...over,
});

const catalogList = [
  place("Colosseum", { requires_booking: true, book_ahead_days: 7 }),
  place("Pantheon"),
  place("Borghese Gallery", { requires_booking: true }),
  place("Capitoline Museums"),
  place("Trastevere Food Tour", { category: "food", best_time_of_day: ["evening"] }),
  place("Jazz Club", { category: "nightlife" }),
  place("Appian Way Hike", { category: "hike", hours: 5, best_time_of_day: ["morning"] }),
  place("Vatican Museums", { hours: 4, lat: 41.906, lng: 12.454 }),
  place("Uffizi", { city: "Florence" }),
  place("Aperitivo Crawl", { category: "food", best_time_of_day: ["evening"] }),
];
const catalog = new Map(catalogList.map((p) => [p.name, p]));
const scored: ScoredPlace[] = catalogList.map((p, i) => ({ ...p, score: 90 - i * 5 }));

const slot = (activity: string, cost = 20, hours = 2) => ({ activity, location: "Rome", duration_hours: hours, cost_usd: cost, tips: "" });
const day = (n: number, m: string, a: string, e: string, city = "Rome"): ItineraryDay => ({
  day_number: n,
  date: `2027-05-0${n}`,
  country: "Italy",
  city,
  day_theme: "",
  morning: slot(m),
  afternoon: slot(a),
  evening: slot(e),
  transport_from_previous: null,
  accommodation: { type: "hotel", name: "", area: "", est_cost_per_night_usd: 100 },
  daily_total_cost_usd: 160,
  local_tip: "",
  event_highlight: null,
  weather_note: "Sunny, 24°C",
});

const trip = [
  day(1, "Colosseum", "Pantheon", "Trastevere Food Tour"),
  day(2, "Vatican Museums", "Free time in Rome", "Free time in Rome"),
];

describe("slotAlternatives", () => {
  it("stays in the same city and time of day and never repeats a trip place", () => {
    const used = usedNames(trip);
    for (const s of ["morning", "afternoon", "evening"] as const) {
      const alts = slotAlternatives({ day: trip[0], slot: s, scored, used, count: 10 });
      expect(alts.length).toBeGreaterThan(0);
      for (const a of alts) {
        const p = catalog.get(a.name)!;
        expect(p.city).toBe("Rome");
        expect(used.has(a.name)).toBe(false);
        expect(suitsSlot(p, s)).toBe(true);
      }
    }
  });

  it("keeps evenings for evening places and long places for mornings", () => {
    const used = usedNames(trip);
    const evening = slotAlternatives({ day: trip[0], slot: "evening", scored, used, count: 10 }).map((a) => a.name);
    expect(evening).toEqual(expect.arrayContaining(["Aperitivo Crawl", "Jazz Club"]));
    expect(evening).not.toContain("Capitoline Museums");
    const afternoon = slotAlternatives({ day: trip[0], slot: "afternoon", scored, used, count: 10 }).map((a) => a.name);
    expect(afternoon).not.toContain("Appian Way Hike");
    expect(afternoon).not.toContain("Jazz Club");
    expect(afternoon).not.toContain("Uffizi");
  });

  it("ranks nearby places first when asked", () => {
    const near = { lat: 41.906, lng: 12.454 };
    const alts = slotAlternatives({ day: trip[0], slot: "morning", scored, used: new Set(), count: 3, near, exclude: ["Vatican Museums"] });
    expect(alts.every((a) => a.distanceKm !== null)).toBe(true);
  });
});

describe("backupsForTrip", () => {
  it("saves up to two backups per slot, none in the trip, none twice a day", () => {
    const backups = backupsForTrip(trip, scored);
    const used = usedNames(trip);
    for (const d of trip) {
      const names = [...backups[d.day_number].morning, ...backups[d.day_number].afternoon, ...backups[d.day_number].evening].map((a) => a.name);
      expect(new Set(names).size).toBe(names.length);
      expect(names.some((n) => used.has(n))).toBe(false);
      expect(backups[d.day_number].morning.length).toBeLessThanOrEqual(2);
    }
  });
});

describe("putPlace", () => {
  it("swaps one slot and keeps the rest of the day, weather and total in step", () => {
    const next = putPlace(trip[0], "afternoon", catalog.get("Capitoline Museums")!);
    expect(next.afternoon.activity).toBe("Capitoline Museums");
    expect(next.morning).toEqual(trip[0].morning);
    expect(next.evening).toEqual(trip[0].evening);
    expect(next.weather_note).toBe(trip[0].weather_note);
    expect(next.daily_total_cost_usd).toBe(160);
  });

  it("frees a 'More time at' slot whose long visit was swapped out", () => {
    const d = { ...trip[1], afternoon: slot("More time at Vatican Museums", 0) };
    const next = putPlace(d, "morning", catalog.get("Capitoline Museums")!);
    expect(next.afternoon.activity).toBe("Free time in Rome");
  });
});

describe("I missed this", () => {
  it("offers later free slots in the same city that suit the place, and moves it", () => {
    const days = [markSkipped(trip[0], "afternoon"), trip[1]];
    expect(days[0].afternoon.skipped).toBe(true);
    const targets = moveTargets(days, 1, "afternoon", catalog);
    expect(targets).toEqual([{ dayNumber: 2, date: "2027-05-02", slot: "afternoon" }]);
    const moved = moveSlot(days[0], "afternoon", days[1], "afternoon", catalog);
    expect(moved.from.afternoon.activity).toBe("Free time in Rome");
    expect(moved.to.afternoon.activity).toBe("Pantheon");
    expect(moved.to.afternoon.skipped).toBeUndefined();
  });

  it("offers nothing in another city", () => {
    const days = [trip[0], day(2, "Uffizi", "Free time in Florence", "Free time in Florence", "Florence")];
    expect(moveTargets(days, 1, "afternoon", catalog)).toEqual([]);
  });
});

describe("replanRestOfDay", () => {
  it("never drops a booked slot", () => {
    const d = day(1, "Pantheon", "Borghese Gallery", "Trastevere Food Tour");
    for (const now of [8 * 60, 11 * 60, 12 * 60 + 30, 14 * 60, 17 * 60]) {
      const r = replanRestOfDay({ day: d, nowMinutes: now, catalog });
      expect(r!.day.afternoon.activity).toBe("Borghese Gallery");
      expect(r!.dropped).not.toContain("Borghese Gallery");
    }
  });

  it("shifts a late morning into a free afternoon", () => {
    const d = day(1, "Capitoline Museums", "Free time in Rome", "Trastevere Food Tour");
    const r = replanRestOfDay({ day: d, nowMinutes: 12 * 60, catalog })!;
    expect(r.day.afternoon.activity).toBe("Capitoline Museums");
    expect(r.day.morning.activity).toBe("Free time in Rome");
    expect(r.day.evening.activity).toBe("Trastevere Food Tour");
  });

  it("drops what no longer fits, keeping order and the best-valued place", () => {
    const d = day(1, "Capitoline Museums", "Pantheon", "Trastevere Food Tour");
    const scores = new Map([["Capitoline Museums", 40], ["Pantheon", 80], ["Trastevere Food Tour", 70]]);
    const r = replanRestOfDay({ day: d, nowMinutes: 12 * 60 + 30, catalog, scores })!;
    expect(r.day.afternoon.activity).toBe("Pantheon");
    expect(r.dropped).toEqual(["Capitoline Museums"]);
  });

  it("leaves past slots alone and returns null after the evening", () => {
    const d = day(1, "Pantheon", "Capitoline Museums", "Trastevere Food Tour");
    const r = replanRestOfDay({ day: d, nowMinutes: 15 * 60, catalog })!;
    expect(r.day.morning).toEqual(d.morning);
    expect(replanRestOfDay({ day: d, nowMinutes: 23 * 60, catalog })).toBeNull();
  });
});

describe("localMinutes", () => {
  it("reads the time in the trip's zone", () => {
    expect(localMinutes(new Date("2027-05-01T10:30:00Z"), "Europe/Rome")).toBe(12 * 60 + 30);
  });
});

describe("Today view helpers (phase 5.7)", () => {
  it("Raining: indoorOnly keeps only indoor places", () => {
    const wet = catalogList.map((p) => ({ ...p, setting: p.name === "Pantheon" || p.name === "Capitoline Museums" ? ("indoor" as const) : ("outdoor" as const) }));
    const wetScored: ScoredPlace[] = wet.map((p, i) => ({ ...p, score: 90 - i * 5 }));
    const d = day(1, "Colosseum", "Borghese Gallery", "Jazz Club");
    const all = slotAlternatives({ day: d, slot: "morning", scored: wetScored, used: usedNames([d]), count: 10 });
    const dry = slotAlternatives({ day: d, slot: "morning", scored: wetScored, used: usedNames([d]), count: 10, indoorOnly: true });
    expect(all.length).toBeGreaterThan(dry.length);
    expect(dry.map((a) => a.name).sort()).toEqual(["Capitoline Museums", "Pantheon"]);
  });

  it("slotNow finds the slot under way and the next one", () => {
    expect(slotNow(8 * 60)).toEqual({ current: null, next: "morning" });
    expect(slotNow(10 * 60)).toEqual({ current: "morning", next: "afternoon" });
    expect(slotNow(19 * 60)).toEqual({ current: "evening", next: null });
    expect(slotNow(23 * 60)).toEqual({ current: null, next: null });
  });

  it("Need food nearby: food places only, closest first, within range", () => {
    const near = { lat: 41.9, lng: 12.5 };
    const list = [
      ...catalogList,
      place("Far Trattoria", { category: "food", lat: 41.95, lng: 12.5 }), // ~5.6 km
      place("Close Pizzeria", { category: "food", lat: 41.901, lng: 12.5 }),
      place("Street Market", { category: "food_festival", lat: 41.91, lng: 12.5 }),
    ];
    const out = foodNearby({ near, catalog: list });
    expect(out.map((f) => f.name)).toEqual(["Aperitivo Crawl", "Trastevere Food Tour", "Close Pizzeria", "Street Market"]);
    expect(out.every((f) => f.distanceKm <= 5)).toBe(true);
  });
});
