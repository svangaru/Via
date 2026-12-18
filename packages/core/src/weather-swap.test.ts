import { describe, expect, it } from "vitest";
import type { ItineraryDay } from "./itinerary/schema";
import type { ExperienceContext } from "./types";
import { applySwap, suggestSwap, withoutKept, usedPlaceNames, weatherAlert, HEAT_PHRASE, RAIN_PHRASE } from "./weather-swap";
import { weatherNote } from "./weather";

const place = (name: string, setting: "indoor" | "outdoor" | "mixed", extra: Partial<ExperienceContext> = {}): ExperienceContext => ({
  id: name, name, city: "Rome", category: "cultural", cost_usd: 20, hours: 3, popularity: 5, lat: 0, lng: 0, description: "", setting, ...extra,
});
const slot = (activity: string, cost = 10) => ({ activity, location: "Rome", duration_hours: 3, cost_usd: cost, tips: "" });
const day = (note: string | undefined, morning = "Appian Way Bike Ride", afternoon = "Gianicolo Walk"): ItineraryDay => ({
  day_number: 2, date: "2026-12-20", country: "IT", city: "Rome", day_theme: "", morning: slot(morning), afternoon: slot(afternoon), evening: slot("Trastevere Dinner"),
  transport_from_previous: null, accommodation: { type: "hotel", name: "", area: "", est_cost_per_night_usd: 100 }, daily_total_cost_usd: 130, local_tip: "", event_highlight: null, weather_note: note,
});
const catalog = [
  place("Appian Way Bike Ride", "outdoor"),
  place("Gianicolo Walk", "outdoor"),
  place("Borghese Gallery", "indoor", { popularity: 9, requires_booking: true, booking_notes: "Book timed entry." }),
  place("Vatican Museums", "indoor", { popularity: 10 }),
  place("Jazz Club", "indoor", { category: "nightlife", popularity: 10 }),
  place("Naples Museum", "indoor", { city: "Naples", popularity: 10 }),
];

describe("weather swaps", () => {
  it("reads alerts back from the weather note", () => {
    const rainy = weatherNote({ date: "2026-12-20", kind: "forecast", highC: 15, lowC: 9, rain: 0.8, code: 63 });
    const hot = weatherNote({ date: "2026-12-20", kind: "forecast", highC: 38, lowC: 25, rain: 0, code: 0 });
    expect(rainy).toContain(RAIN_PHRASE);
    expect(hot).toContain(HEAT_PHRASE);
    expect(weatherAlert(rainy)).toBe("rain");
    expect(weatherAlert(hot)).toBe("heat");
    expect(weatherAlert("Usually 14°/7°C this time of year")).toBeNull();
  });

  it("swaps the first outdoor slot for the best unused indoor place in the same city", () => {
    const d = day(`Forecast: Rain. ${RAIN_PHRASE}`);
    const used = new Set([...usedPlaceNames([d]), "Vatican Museums"]);
    expect(suggestSwap(d, catalog, used)).toEqual({ slot: "morning", alert: "rain", from: "Appian Way Bike Ride", to: "Borghese Gallery" });
    expect(suggestSwap(day(`Forecast: Clear. ${HEAT_PHRASE}`), catalog, new Set())?.slot).toBe("afternoon");
    expect(suggestSwap(day("Forecast: Clear"), catalog, new Set())).toBeNull();
    expect(suggestSwap(day(`x. ${RAIN_PHRASE}`, "Borghese Gallery", "Vatican Museums"), catalog, new Set())).toBeNull();
    // No indoor place left: a sheltered "mixed" one (a temple), never a mixed beach club.
    const mixed = [...catalog.slice(0, 2), place("Beach Club", "mixed", { category: "beach", popularity: 10 }), place("Temple", "mixed", { category: "spiritual" })];
    expect(suggestSwap(day(`x. ${RAIN_PHRASE}`), mixed, new Set())?.to).toBe("Temple");
  });

  it("applies a swap and keeps the daily total right", () => {
    const d = day(`Forecast: Rain. ${RAIN_PHRASE}`);
    const swapped = applySwap(d, { slot: "morning", alert: "rain", from: "Appian Way Bike Ride", to: "Borghese Gallery" }, catalog[2]);
    expect(swapped.morning.activity).toBe("Borghese Gallery");
    expect(swapped.morning.tips).toBe("Swapped in for Appian Way Bike Ride because of rain in the forecast. Book timed entry.");
    expect(swapped.daily_total_cost_usd).toBe(140);
    expect(swapped.afternoon).toEqual(d.afternoon);
  });
});

describe("kept swaps", () => {
  const swaps = {
    2: { slot: "morning" as const, alert: "rain" as const, from: "Boboli Gardens", to: "Uffizi Gallery" },
    3: { slot: "afternoon" as const, alert: "heat" as const, from: "Beach", to: "Museum" },
  };
  it("hides the kept slot's suggestion", () => {
    const out = withoutKept(swaps, [{ dayNumber: 2, slot: "morning", from: "Boboli Gardens", to: "Uffizi Gallery" }]);
    expect(Object.keys(out)).toEqual(["3"]);
  });
  it("stays hidden when a different indoor place would now be suggested", () => {
    const out = withoutKept(swaps, [{ dayNumber: 2, slot: "morning", from: "Boboli Gardens", to: "Bargello" }]);
    expect(Object.keys(out)).toEqual(["3"]);
  });
  it("shows again once a different place is in the slot", () => {
    const out = withoutKept(swaps, [{ dayNumber: 2, slot: "morning", from: "Piazzale Michelangelo", to: "Uffizi Gallery" }]);
    expect(Object.keys(out)).toEqual(["2", "3"]);
  });
});
