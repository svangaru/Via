import { prisma } from "@via/db/client";
import { todayInZone } from "@via/core/dates";
import { bookByReminders, bookingIndex, type BookByReminder } from "@via/core/itinerary/booking";
import { suggestSwap, usedPlaceNames, withoutKept, type SwapSuggestion } from "@via/core/weather-swap";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { ExperienceContext } from "@via/core/types";

/**
 * What the whole trip should know about (phase 5, Dec 18, 2026): weather
 * swaps on offer and places to book soon (confirmed trips only, phase 5.7). Everyone on the trip sees both;
 * only editors and the owner act on swaps. In-app only: no email or push.
 */
export interface TripAlerts {
  /** Weather swaps nobody has turned down, by day number. */
  swaps: Record<number, SwapSuggestion>;
  /** Book-by dates within 14 days (or past, with the day still ahead). */
  bookBy: BookByReminder[];
}

/** Swaps someone on the trip answered with "Keep plan" (weather_swap_decisions). */
export async function keptSwaps(tripId: string) {
  const rows = await prisma.weatherSwapDecision.findMany({
    where: { tripId, decision: "keep" },
    select: { dayNumber: true, slot: true, fromPlace: true, toPlace: true },
  });
  return rows.map((r) => ({ dayNumber: r.dayNumber, slot: r.slot, from: r.fromPlace, to: r.toPlace }));
}

/** Every weather swap on offer for the itinerary, before removing kept ones. */
export function allSwaps(days: ItineraryDay[], experiences: ExperienceContext[]): Record<number, SwapSuggestion> {
  const used = usedPlaceNames(days);
  const out: Record<number, SwapSuggestion> = {};
  for (const d of days) {
    const s = suggestSwap(d, experiences, used);
    if (s) out[d.day_number] = s;
  }
  return out;
}

export async function loadTripAlerts(params: {
  tripId: string;
  days: ItineraryDay[];
  experiences: ExperienceContext[];
  /** IANA zone of the trip's first day, for "today". */
  timezone: string;
  /** Phase 5.7: book-by reminders only for trips people are taking. */
  confirmed: boolean;
  now?: Date;
}): Promise<TripAlerts> {
  const swaps = withoutKept(allSwaps(params.days, params.experiences), await keptSwaps(params.tripId));
  if (!params.confirmed) return { swaps, bookBy: [] };
  const today = todayInZone(params.timezone, params.now);
  return { swaps, bookBy: bookByReminders(params.days, bookingIndex(params.experiences), today) };
}
