import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { saveTripSchema } from "@via/core/api/schemas";
import { saveDraftTrip, loadTripAs } from "@/server/trips";
import { deleteTrip } from "@/server/profile";
import { dbToTripInput, dbToPrefs } from "@via/db/trip-mapping";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const trip = await loadTripAs(userId, params.id, "viewer");
    return NextResponse.json({
      role: trip.role,
      tripId: trip.id,
      trip: dbToTripInput(trip, trip.preferences),
      prefs: dbToPrefs(trip.preferences),
      status: trip.status,
      /** Group trips (phase 5.6): the wizard sends the organizer back to the group page with the routes. */
      groupStage: trip.groupStage,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const body = saveTripSchema.parse(await req.json());
    const tripId = await saveDraftTrip(userId, body, params.id);
    return NextResponse.json({ tripId });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    if (!(await deleteTrip(userId, params.id))) throw new HttpError(404, "Trip not found");
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
}

function errorResponse(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 400 });
}
