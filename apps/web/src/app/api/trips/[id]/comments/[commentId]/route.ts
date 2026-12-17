import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { deleteComment } from "@/server/group";

export const dynamic = "force-dynamic";

/** The author, or the trip's owner, deletes a comment. */
export async function DELETE(_req: Request, { params }: { params: { id: string; commentId: string } }) {
  try {
    const userId = await requireUserId();
    const trip = await loadTripAs(userId, params.id, "viewer");
    if (!/^[0-9a-f-]{36}$/i.test(params.commentId)) throw new HttpError(404, "Comment not found");
    if (!(await deleteComment(params.id, params.commentId, userId, trip.role === "owner"))) {
      throw new HttpError(404, "Comment not found");
    }
    return NextResponse.json({ deleted: params.commentId });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not delete" }, { status: 400 });
  }
}
