import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadOwnedTrip } from "@/server/trips";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { loadActiveItinerary, replaceItineraryDay } from "@via/db/persist";
import { applySwap, suggestSwap, usedPlaceNames } from "@via/core/weather-swap";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  dayNumber: z.number().int().positive(),
  slot: z.enum(["morning", "afternoon", "evening"]),
  to: z.string().min(1),
});

/**
 * Accepts a weather swap. The suggestion is worked out again here and must
 * match what the traveler saw, so only real suggestions can be applied.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { dayNumber, slot, to } = bodySchema.parse(await req.json());

    const trip = await loadOwnedTrip(userId, params.id);
    if (!trip) throw new HttpError(404, "Trip not found");
    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary");
    const day = active.days.find((d) => d.day_number === dayNumber);
    if (!day) throw new HttpError(404, "Day not found");

    const tripInput = dbToTripInput(trip, trip.preferences);
    const { experiences, events } = await cachedGroundingContext(tripInput.countries, tripInput.startDate, tripInput.endDate);
    const swap = suggestSwap(day, experiences, usedPlaceNames(active.days));
    const place = experiences.find((e) => e.name === to);
    if (!swap || swap.slot !== slot || swap.to !== to || !place) {
      throw new HttpError(409, "That swap is no longer suggested. Reload the trip to see the latest weather");
    }

    const updated = applySwap(day, swap, place);
    await replaceItineraryDay({ itineraryId: active.itineraryId, day: updated, experiences, events });
    return NextResponse.json({ day: updated });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
