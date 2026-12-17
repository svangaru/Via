import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { resetInvite, revokeInvite } from "@/server/people";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ role: z.enum(["editor", "viewer"]) });

/** Owner: a new invite link for the role (the old one stops working). */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { role } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "owner");
    const invite = await resetInvite(params.id, userId, role);
    return NextResponse.json({ role, invite });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Owner: turns the role's invite link off. */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { role } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "owner");
    await revokeInvite(params.id, role);
    return NextResponse.json({ role, invite: null });
  } catch (err) {
    return errorResponse(err);
  }
}

function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  return NextResponse.json({ error: err instanceof Error ? err.message : "Unexpected error" }, { status: 400 });
}
