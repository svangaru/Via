import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/lib/api/session";
import { loadOwnedTrip } from "@/lib/api/trips";
import { loadActiveItinerary } from "@/lib/itinerary/persist";
import { dbToTripInput } from "@/lib/trip-mapping";

export const dynamic = "force-dynamic";

/** GET /api/trips/[id]/export-json — downloads the active itinerary as JSON. Owner only. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const trip = await loadOwnedTrip(userId, params.id);
    if (!trip) throw new HttpError(404, "Trip not found");

    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary to export");

    const t = dbToTripInput(trip, trip.preferences);
    const exported = {
      trip: {
        countries: t.countries,
        startDate: t.startDate,
        endDate: t.endDate,
        startCity: t.startCity,
        endCity: t.endCity,
        groupSize: t.groupSize,
        budgetPerDayUsd: t.budget,
      },
      days: active.days,
    };

    const filename = `${t.countries[0] ?? "trip"}-${t.startDate}.json`;
    return NextResponse.json(exported, {
      headers: { "Content-Disposition": `attachment; filename="${filename}"` },
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[export-json] Error:", err);
    return NextResponse.json({ error: "Failed to export JSON" }, { status: 500 });
  }
}
