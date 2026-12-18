import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { z } from "zod";
import { regenerateDaySchema } from "@via/core/api/schemas";
import { loadTripAs } from "@/server/trips";
import { assertNotWriting } from "@/server/writing";
import { groupPlanning, withoutVotedOut, planningTrip } from "@/server/group";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { loadActiveItinerary, saveEditedVersion } from "@via/db/persist";
import { regenerateDay } from "@/server/itinerary/regenerate";
import {
  assertWithinQuota,
  QuotaExceededError,
} from "@via/integrations/guardrails";
import { logGeneration } from "@via/integrations/usage";
import { isAdminUser } from "@/server/admin";

export const dynamic = "force-dynamic";

/** Regenerates one day of the active itinerary, keeping locked days fixed. */
export async function POST(
  req: Request,
  { params }: { params: { id: string } },
) {
  const started = Date.now();
  try {
    const userId = await requireUserId();
    const json = await req.json();
    const { dayNumber, lockedDayNumbers } = regenerateDaySchema.parse(json);
    const engine = z.enum(["mock", "live"]).default("live").parse(json.engine);

    const trip = await loadTripAs(userId, params.id, "editor");
    await assertNotWriting(params.id);

    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary to regenerate");

    try {
      await assertWithinQuota(userId, "day", { unlimited: await isAdminUser(userId) });
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        await logGeneration({
          userId,
          tripId: params.id,
          kind: "day",
          engine,
          source: "none",
          status: "rate_limited",
          latencyMs: Date.now() - started,
        });
      }
      throw err;
    }

    const group = await groupPlanning(params.id, trip.preferences);
    const tripInput = planningTrip(dbToTripInput(trip, trip.preferences), group);
    const prefs = group.prefs;
    const { experiences, events } = await cachedGroundingContext(
      tripInput.countries,
      tripInput.startDate,
      tripInput.endDate,
    );

    const result = await regenerateDay({
      ctx: { trip: tripInput, prefs },
      // Places the group voted down can't come back in a redo.
      experiences: withoutVotedOut(experiences, group.out),
      events,
      currentDays: active.days,
      dayNumber,
      lockedDayNumbers,
      requested: engine,
      audit: { userId, tripId: params.id },
    });

    // A new version (phase 5.5), so the traveler can switch back.
    const before = active.days.find((d) => d.day_number === dayNumber);
    const versionId = await saveEditedVersion({
      tripId: params.id,
      baseItineraryId: active.itineraryId,
      days: active.days.map((d) =>
        d.day_number === dayNumber ? { ...result.day, weather_note: result.day.weather_note ?? before?.weather_note, alternates: before?.alternates } : d,
      ),
      changedDays: [dayNumber],
      changeNote: `Redid day ${dayNumber}`,
      experiences,
      events,
    });

    await logGeneration({
      userId,
      tripId: params.id,
      itineraryId: versionId,
      kind: "day",
      engine: result.engine,
      source: result.source,
      status: result.status,
      model: result.model,
      usage: result.usage,
      costUsdMicros: result.costUsdMicros,
      latencyMs: Date.now() - started, // whole request; Claude's own time is in api_usage
    });

    return NextResponse.json({ day: result.day, engine: result.engine, versionId });
  } catch (err) {
    if (err instanceof QuotaExceededError) {
      return NextResponse.json(
        { error: err.message, resetAt: err.resetAt },
        { status: 429 },
      );
    }
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
