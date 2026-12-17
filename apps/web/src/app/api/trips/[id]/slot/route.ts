import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { runSlotAction, slotActionSchema } from "@/server/slot-actions";
import { QuotaExceededError } from "@via/integrations/guardrails";

export const dynamic = "force-dynamic";

/** Slot-level changes (phase 5.5): see runSlotAction. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const started = Date.now();
  try {
    const userId = await requireUserId();
    const body = slotActionSchema.parse(await req.json());
    return NextResponse.json(await runSlotAction(userId, params.id, body, started));
  } catch (err) {
    if (err instanceof QuotaExceededError) return NextResponse.json({ error: err.message, resetAt: err.resetAt }, { status: 429 });
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
