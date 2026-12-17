import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { transferOwnership } from "@/server/people";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ userId: z.string().uuid() });

/** Owner: hand the trip to an editor; the old owner stays on as an editor. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { userId: newOwner } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "owner");
    if (!(await transferOwnership(params.id, userId, newOwner))) {
      throw new HttpError(409, "Only someone who can edit this trip can become its owner");
    }
    return NextResponse.json({ owner: newOwner });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not transfer" }, { status: 400 });
  }
}
