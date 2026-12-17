import { requireUserId, HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { loadActiveItinerary } from "@via/db/persist";
import { buildIcs } from "@via/core/calendar";
import { countryFlavor } from "@via/core/constants";

export const dynamic = "force-dynamic";

/** The trip as an .ics file: one all-day event per day, for Apple or Google Calendar. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const trip = await loadTripAs(userId, params.id, "viewer");
    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary yet");
    const title = `Via · ${trip.countries.map((c) => countryFlavor(c).name).join(", ")}`;
    const ics = buildIcs({
      tripId: params.id,
      title,
      days: active.days,
      url: `${new URL(req.url).origin}/trip/${params.id}`,
    });
    const file = `via-${trip.countries.join("-").toLowerCase()}-${active.days[0]?.date ?? "trip"}.ics`;
    return new Response(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 400;
    return new Response(err instanceof Error ? err.message : "Could not export", { status });
  }
}
