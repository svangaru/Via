import type { ItineraryDay } from "./itinerary/schema";
import type { ExperienceContext } from "./types";

/**
 * Weather swaps: when the forecast says rain or heat on a day with an outdoor
 * place, suggest the best indoor place in the same city instead. Suggestions
 * only: the traveler taps Swap to accept, plans never change on their own.
 * (Group approval comes with group trips in phase 5.)
 *
 * The weather note (from ./weather) carries the alert as a fixed phrase, so no
 * extra column is needed: weatherAlert() reads it back.
 */

export const RAIN_PHRASE = "Keep an indoor plan handy";
export const HEAT_PHRASE = "Very hot, keep the afternoon indoors";
/** Forecast high (°C) that counts as very hot. */
export const HEAT_C = 35;

export type WeatherAlert = "rain" | "heat";
export type SlotName = "morning" | "afternoon" | "evening";

export interface SwapSuggestion {
  slot: SlotName;
  alert: WeatherAlert;
  /** The outdoor place now in the slot. */
  from: string;
  /** The indoor catalog place to put there instead. */
  to: string;
}

export function weatherAlert(note: string | undefined | null): WeatherAlert | null {
  if (!note) return null;
  if (note.includes(RAIN_PHRASE)) return "rain";
  if (note.includes(HEAT_PHRASE)) return "heat";
  return null;
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** "Mixed" places that still work in rain or heat (museums, temples, spas, food halls). */
const SHELTERED = new Set(["cultural", "spiritual", "wellness", "food"]);

/** Categories that make no sense as a daytime stand-in. */
const NOT_A_SWAP = new Set(["nightlife", "concert", "event", "music"]);

/**
 * The swap for one day, or null. Rain looks at the morning, then the afternoon.
 * Heat looks only at the afternoon. `usedNames` = every place already in the
 * trip, so a swap never repeats one.
 */
export function suggestSwap(
  day: ItineraryDay,
  catalog: ExperienceContext[],
  usedNames: Set<string>,
): SwapSuggestion | null {
  const alert = weatherAlert(day.weather_note);
  if (!alert) return null;
  const byName = new Map(catalog.map((e) => [e.name, e]));
  const slots: SlotName[] = alert === "rain" ? ["morning", "afternoon"] : ["afternoon"];

  for (const slot of slots) {
    const from = byName.get(day[slot].activity);
    if (!from || from.setting !== "outdoor") continue;
    const candidates = catalog.filter(
      (e) =>
        e.setting !== "outdoor" &&
        norm(e.city) === norm(day.city) &&
        !usedNames.has(e.name) &&
        !NOT_A_SWAP.has(e.category) &&
        e.hours <= Math.max(from.hours, 3) + 1,
    );
    // Fully indoor first. Most museums and temples are tagged "mixed", so
    // those come next, then nothing (a mixed beach club is no help in rain).
    const best = (list: ExperienceContext[]) =>
      [...list].sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name))[0];
    const to =
      best(candidates.filter((e) => e.setting === "indoor")) ??
      best(candidates.filter((e) => e.setting === "mixed" && SHELTERED.has(e.category)));
    if (to) return { slot, alert, from: from.name, to: to.name };
  }
  return null;
}

/** Every place name used anywhere in the itinerary. */
export function usedPlaceNames(days: ItineraryDay[]): Set<string> {
  return new Set(days.flatMap((d) => [d.morning.activity, d.afternoon.activity, d.evening.activity]));
}

/** The day with the swap applied: new place in the slot, daily total adjusted. */
export function applySwap(day: ItineraryDay, swap: SwapSuggestion, place: ExperienceContext): ItineraryDay {
  const old = day[swap.slot];
  const why = swap.alert === "rain" ? "rain in the forecast" : "the heat";
  const booking = place.requires_booking && place.booking_notes ? ` ${place.booking_notes}` : "";
  return {
    ...day,
    [swap.slot]: {
      activity: place.name,
      location: place.city,
      duration_hours: place.hours,
      cost_usd: place.cost_usd,
      tips: `Swapped in for ${old.activity} because of ${why}.${booking}`,
    },
    daily_total_cost_usd: Math.max(0, day.daily_total_cost_usd - old.cost_usd + place.cost_usd),
  };
}

/**
 * A swap someone on the trip turned down ("Keep plan"), as stored in
 * plan_changes (kind "weather_kept"). Group trips decide once for everyone
 * (phase 5, Dec 18, 2026): a kept suggestion stops showing for the whole group.
 */
export interface KeptSwap {
  dayNumber: number;
  slot: string | null;
  from: string | null;
  to: string | null;
}

/**
 * The suggestions nobody has turned down yet. "Keep plan" keeps the place in
 * that slot, so any swap for the same day, slot and place stays hidden, even
 * if a different indoor place would now be suggested.
 */
export function withoutKept(
  swaps: Record<number, SwapSuggestion>,
  kept: KeptSwap[],
): Record<number, SwapSuggestion> {
  const out: Record<number, SwapSuggestion> = {};
  for (const [day, s] of Object.entries(swaps)) {
    const n = Number(day);
    if (kept.some((k) => k.dayNumber === n && k.slot === s.slot && k.from === s.from)) continue;
    out[n] = s;
  }
  return out;
}
