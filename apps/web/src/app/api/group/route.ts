import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { createGroupSchema, createGroupTrip } from "@/server/group-trip";

export const dynamic = "force-dynamic";

/** Starts a group trip (phase 5.6); the caller is its organizer. */
export async function POST(req: Request) {
  try {
    const userId = await requireUserId();
    const body = createGroupSchema.parse(await req.json());
    const tripId = await createGroupTrip(userId, body);
    return NextResponse.json({ tripId }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unexpected error" }, { status: 400 });
  }
}
