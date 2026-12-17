import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { loadOwnedTrip } from "@/server/trips";
import { activateItinerary } from "@via/db/persist";

/** Makes an older itinerary version the trip's current one. */
export async function POST(
  _req: Request,
  { params }: { params: { id: string; versionId: string } },
) {
  try {
    const userId = await requireUserId();
    if (!(await loadOwnedTrip(userId, params.id)))
      throw new HttpError(404, "Trip not found");
    if (!(await activateItinerary(params.id, params.versionId)))
      throw new HttpError(404, "Version not found");
    return NextResponse.json({ active: params.versionId });
  } catch (err) {
    if (err instanceof HttpError)
      return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json(
      { error: "Could not switch version" },
      { status: 400 },
    );
  }
}
