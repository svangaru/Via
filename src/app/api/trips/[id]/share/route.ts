import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId, HttpError } from "@/lib/api/session";
import { loadOwnedTrip } from "@/lib/api/trips";
import { loadActiveItinerary } from "@/lib/itinerary/persist";
import { generateShareToken, buildShareUrl } from "@/lib/sharing";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips/[id]/share — creates (or returns the existing) public share
 * link for the trip's active itinerary. Owner only.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const trip = await loadOwnedTrip(userId, params.id);
    if (!trip) throw new HttpError(404, "Trip not found");

    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary to share");

    let shareToken = active.shareToken;
    if (!shareToken) {
      shareToken = generateShareToken();
      await prisma.itinerary.update({
        where: { id: active.itineraryId },
        data: { shareToken, isShared: true, sharedAt: new Date() },
      });
    }

    const shareUrl = buildShareUrl(shareToken, req.headers.get("origin") ?? undefined);
    return NextResponse.json({ shareToken, shareUrl });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[share] Error:", err);
    return NextResponse.json({ error: "Failed to create share link" }, { status: 500 });
  }
}
