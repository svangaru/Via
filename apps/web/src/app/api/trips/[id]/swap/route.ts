import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { assertNotWriting } from "@/server/writing";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { loadActiveItinerary, logPlanChanges, saveEditedVersion } from "@via/db/persist";
import { applySwap, suggestSwap, usedPlaceNames, withoutKept } from "@via/core/weather-swap";
import { prisma } from "@via/db/client";
import { keptSwaps } from "@/server/trip-alerts";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  dayNumber: z.number().int().positive(),
  slot: z.enum(["morning", "afternoon", "evening"]),
  to: z.string().min(1),
  /** "accept" makes the swap; "keep" turns it down for everyone on the trip. */
  decision: z.enum(["accept", "keep"]).default("accept"),
});

/**
 * Accepts or turns down a weather swap (editors and the owner; viewers see the
 * suggestion but can't decide). The suggestion is worked out again here and
 * must match what the traveler saw, so only real suggestions can be applied.
 * Either answer goes in the trip's activity feed, and a kept suggestion stops
 * showing for everyone (phase 5, Dec 18, 2026).
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { dayNumber, slot, to, decision } = bodySchema.parse(await req.json());

    const trip = await loadTripAs(userId, params.id, "editor");
    await assertNotWriting(params.id);
    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary");
    const day = active.days.find((d) => d.day_number === dayNumber);
    if (!day) throw new HttpError(404, "Day not found");

    const tripInput = dbToTripInput(trip, trip.preferences);
    const { experiences, events } = await cachedGroundingContext(tripInput.countries, tripInput.startDate, tripInput.endDate);
    const suggested = suggestSwap(day, experiences, usedPlaceNames(active.days));
    const swap = suggested ? (withoutKept({ [dayNumber]: suggested }, await keptSwaps(params.id))[dayNumber] ?? null) : null;
    const place = experiences.find((e) => e.name === to);
    if (!swap || swap.slot !== slot || swap.to !== to || !place) {
      throw new HttpError(409, "That swap is no longer suggested. Reload the trip to see the latest weather");
    }
    const answer = { tripId: params.id, userId, itineraryId: active.itineraryId, dayNumber, slot, fromPlace: swap.from, toPlace: swap.to };

    if (decision === "keep") {
      await prisma.weatherSwapDecision.create({ data: { ...answer, decision: "keep" } });
      return NextResponse.json({ kept: true });
    }

    const updated = applySwap(day, swap, place);
    // A new version (phase 5.5), so the traveler can switch back.
    const versionId = await saveEditedVersion({
      tripId: params.id,
      baseItineraryId: active.itineraryId,
      days: active.days.map((d) => (d.day_number === dayNumber ? updated : d)),
      changedDays: [dayNumber],
      changeNote: `Day ${dayNumber} ${slot}: ${swap.from} → ${swap.to} (weather)`,
      experiences,
      events,
    });
    await logPlanChanges([
      { tripId: params.id, userId, itineraryId: versionId, dayNumber, slot, kind: "weather_swap", reason: "weather", oldPlace: swap.from, newPlace: swap.to },
    ]);
    await prisma.weatherSwapDecision.create({ data: { ...answer, decision: "accept" } });
    return NextResponse.json({ day: updated, versionId });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
