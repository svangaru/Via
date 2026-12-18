import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { activateItinerary } from "@via/db/persist";
import { logPlanSwitch } from "@/server/plan-status";
import { assertNotWriting } from "@/server/writing";

/**
 * Makes an older itinerary version the trip's current one. On a confirmed
 * trip (phase 5.7) the page asks first, and the version becomes the active plan.
 */
export async function POST(
  _req: Request,
  { params }: { params: { id: string; versionId: string } },
) {
  try {
    const userId = await requireUserId();
    const trip = await loadTripAs(userId, params.id, "editor");
    await assertNotWriting(params.id);
    if (!(await activateItinerary(params.id, params.versionId)))
      throw new HttpError(404, "Version not found");
    if (trip.status === "confirmed") await logPlanSwitch(params.id, userId, params.versionId);
    return NextResponse.json({ active: params.versionId, confirmed: trip.status === "confirmed" });
  } catch (err) {
    if (err instanceof HttpError)
      return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json(
      { error: "Could not switch version" },
      { status: 400 },
    );
  }
}
