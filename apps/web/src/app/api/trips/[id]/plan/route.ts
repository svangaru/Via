import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { confirmPlan, undoConfirm } from "@/server/plan-status";

export const dynamic = "force-dynamic";

/** "Use this plan" (phase 5.7): the trip's current version becomes the plan. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    return NextResponse.json({ confirmed: true, ...(await confirmPlan(userId, params.id)) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Owner: undo, back to planning. */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    await undoConfirm(userId, params.id);
    return NextResponse.json({ confirmed: false });
  } catch (err) {
    return errorResponse(err);
  }
}

function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  return NextResponse.json({ error: err instanceof Error ? err.message : "Unexpected error" }, { status: 400 });
}
