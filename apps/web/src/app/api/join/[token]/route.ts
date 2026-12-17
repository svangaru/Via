import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { joinByToken, JoinError } from "@/server/people";

export const dynamic = "force-dynamic";

/**
 * Joins a trip by invite link. A POST from the join page's button, never a
 * GET, so chat apps that fetch link previews can't add anyone.
 */
export async function POST(_req: Request, { params }: { params: { token: string } }) {
  try {
    const userId = await requireUserId();
    const joined = await joinByToken(userId, params.token);
    return NextResponse.json(joined);
  } catch (err) {
    if (err instanceof JoinError) {
      return NextResponse.json({ error: err.message, reason: err.reason }, { status: err.reason === "dead" ? 404 : 409 });
    }
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not join" }, { status: 400 });
  }
}
