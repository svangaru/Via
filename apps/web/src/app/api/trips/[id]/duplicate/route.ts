import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId, HttpError } from "@/server/session";
import { duplicateTrip } from "@/server/profile";

const bodySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD"),
});

/** Copies a trip (countries, cities, flights, sliders) as a new draft with new dates. */
export async function POST(
  req: Request,
  { params }: { params: { id: string } },
) {
  try {
    const userId = await requireUserId();
    const { startDate } = bodySchema.parse(await req.json());
    const tripId = await duplicateTrip(userId, params.id, startDate);
    if (!tripId) throw new HttpError(404, "Trip not found");
    return NextResponse.json({ tripId }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpError)
      return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not duplicate" },
      { status: 400 },
    );
  }
}
