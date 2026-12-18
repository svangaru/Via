import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadGroupView, runGroupAction } from "@/server/group-trip";

export const dynamic = "force-dynamic";

/** The group page's view for the caller. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    return NextResponse.json(await loadGroupView(userId, params.id));
  } catch (err) {
    return errorResponse(err);
  }
}

/** One group change (dates, votes, flights, organizer decisions): see runGroupAction. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    return NextResponse.json(await runGroupAction(userId, params.id, await req.json()));
  } catch (err) {
    return errorResponse(err);
  }
}

function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  return NextResponse.json({ error: err instanceof Error ? err.message : "Unexpected error" }, { status: 400 });
}
