import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { removeMember, setMemberRole } from "@/server/people";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ role: z.enum(["editor", "viewer"]) });

/** Owner: switch a member between editing and viewing. */
export async function PATCH(req: Request, { params }: { params: { id: string; userId: string } }) {
  try {
    const userId = await requireUserId();
    const { role } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "owner");
    if (!(await setMemberRole(params.id, params.userId, role))) throw new HttpError(404, "Not on this trip");
    return NextResponse.json({ userId: params.userId, role });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Owner removes a member, or a member leaves (their own id). The owner can't leave. */
export async function DELETE(_req: Request, { params }: { params: { id: string; userId: string } }) {
  try {
    const userId = await requireUserId();
    // "me" lets the profile page leave a trip without knowing the user's id.
    const memberId = params.userId === "me" ? userId : params.userId;
    const leaving = memberId === userId;
    const trip = await loadTripAs(userId, params.id, leaving ? "viewer" : "owner");
    if (leaving && trip.role === "owner") throw new HttpError(400, "The owner can't leave their own trip. Delete it instead");
    if (!(await removeMember(params.id, memberId, leaving ? "left" : "removed"))) throw new HttpError(404, "Not on this trip");
    return NextResponse.json({ removed: memberId });
  } catch (err) {
    return errorResponse(err);
  }
}

function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  return NextResponse.json({ error: err instanceof Error ? err.message : "Unexpected error" }, { status: 400 });
}
