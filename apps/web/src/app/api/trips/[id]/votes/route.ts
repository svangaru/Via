import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { castVote } from "@/server/group";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  placeName: z.string().trim().min(1).max(200),
  /** 1 up, -1 down, 0 clears the vote. */
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

/** Any member votes on a place; the next plan or day redo takes the votes in. */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { placeName, value } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "viewer");
    await castVote(params.id, userId, placeName, value);
    return NextResponse.json({ placeName, value });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not vote" }, { status: 400 });
  }
}
