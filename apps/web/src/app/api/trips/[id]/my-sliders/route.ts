import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { saveMySliders } from "@/server/group";
import { cleanPersonal } from "@via/core/group";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ sliders: z.record(z.string(), z.number()).nullable() });

/** Any member saves their own sliders (null stops them counting). Used the next time the trip is planned. */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const { sliders } = bodySchema.parse(await req.json());
    await loadTripAs(userId, params.id, "viewer");
    const clean = sliders ? cleanPersonal(sliders) : null;
    await saveMySliders(params.id, userId, clean);
    return NextResponse.json({ sliders: clean });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save" }, { status: 400 });
  }
}
