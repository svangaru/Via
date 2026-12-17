import { NextResponse } from "next/server";
import { requireUserId, HttpError } from "@/server/session";
import { joinByToken } from "@/server/people";

export const dynamic = "force-dynamic";

/**
 * Joins a trip by invite link. A POST from the join page's button, never a
 * GET, so chat apps that fetch link previews can't add anyone.
 */
export async function POST(_req: Request, { params }: { params: { token: string } }) {
  try {
    const userId = await requireUserId();
    const joined = await joinByToken(userId, params.token);
    if (!joined) throw new HttpError(404, "This invite link has been turned off or reset. Ask for a new one");
    return NextResponse.json(joined);
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not join" }, { status: 400 });
  }
}
