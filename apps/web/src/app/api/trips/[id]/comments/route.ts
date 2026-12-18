import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { addComment } from "@/server/group";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  /** 0 = the group page itself (phase 5.6). */
  dayNumber: z.number().int().nonnegative().max(60),
  body: z.string().trim().min(1, "Write something first").max(2000, "Keep it under 2,000 characters"),
});

/** Any member comments on a day. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { dayNumber, body } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "viewer");
    const created = await addComment(params.id, userId, dayNumber, body);
    return NextResponse.json({ id: created.id, createdAt: created.createdAt.toISOString(), dayNumber, body }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid comment" }, { status: 400 });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not comment" }, { status: 400 });
  }
}
