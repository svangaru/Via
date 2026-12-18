import { describe, expect, it } from "vitest";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import { mergeWrittenDays } from "./draft";

const slot = (activity: string, tips = "") => ({ activity, location: "Rome", duration_hours: 2, cost_usd: 20, tips });
const day = (n: number, places: [string, string, string], over: Partial<ItineraryDay> = {}): ItineraryDay => ({
  day_number: n,
  date: `2027-04-${String(9 + n).padStart(2, "0")}`,
  country: "Italy",
  city: "Rome",
  day_theme: "planner theme",
  morning: slot(places[0]),
  afternoon: slot(places[1]),
  evening: slot(places[2]),
  transport_from_previous: null,
  accommodation: { type: "hotel", name: "", area: "", est_cost_per_night_usd: 0 },
  daily_total_cost_usd: 100,
  local_tip: "",
  event_highlight: null,
  ...over,
});

const planner = [day(1, ["Colosseum", "Pantheon", "Trastevere"]), day(2, ["Vatican", "Borghese", "Monti"])];

describe("mergeWrittenDays", () => {
  it("takes Claude's text when the days and places line up", () => {
    const written = planner.map((d) => ({
      ...d,
      day_theme: "Ancient Rome",
      morning: { ...d.morning, tips: "Go early" },
    }));
    const r = mergeWrittenDays(planner, written);
    expect(r.aligned).toBe(true);
    expect(r.keptSlots).toBe(0);
    expect(r.days[0].day_theme).toBe("Ancient Rome");
    expect(r.days[0].morning.tips).toBe("Go early");
  });

  it("keeps the planner's slot where Claude changed the place", () => {
    const written = planner.map((d, i) => (i === 1 ? { ...d, afternoon: slot("Somewhere else", "nice") } : d));
    const r = mergeWrittenDays(planner, written);
    expect(r.aligned).toBe(true);
    expect(r.keptSlots).toBe(1);
    expect(r.days[1].afternoon.activity).toBe("Borghese");
  });

  it("keeps the whole planner version when the days don't line up", () => {
    expect(mergeWrittenDays(planner, planner.slice(0, 1)).aligned).toBe(false);
    const moved = [planner[0], { ...planner[1], city: "Florence" }];
    const r = mergeWrittenDays(planner, moved);
    expect(r.aligned).toBe(false);
    expect(r.days).toBe(planner);
  });

  it("keeps the draft's weather and never takes backups from the writer", () => {
    const withWeather = [day(1, ["Colosseum", "Pantheon", "Trastevere"], { weather_note: "Sunny, 18°C" })];
    const written = [{ ...withWeather[0], weather_note: undefined, alternates: { morning: [], afternoon: [], evening: [] } }];
    const r = mergeWrittenDays(withWeather, written);
    expect(r.days[0].weather_note).toBe("Sunny, 18°C");
    expect(r.days[0].alternates).toBeUndefined();
  });
});
