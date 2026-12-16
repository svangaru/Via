import { notFound } from "next/navigation";
import { isValidShareToken } from "@/server/sharing";
import { loadSharedItinerary } from "@via/db/persist";
import { dbToTripInput } from "@via/db/trip-mapping";
import { countryFlavor } from "@via/core/constants";
import { ItineraryView } from "@/components/itinerary/ItineraryView";

export const dynamic = "force-dynamic";

/** /share/[token] — public, read-only view of a shared itinerary. No auth. */
export default async function SharePage({ params }: { params: { token: string } }) {
  if (!isValidShareToken(params.token)) notFound();

  const shared = await loadSharedItinerary(params.token);
  if (!shared) notFound();

  const t = dbToTripInput(shared.trip, shared.trip.preferences);
  const primaryCode = t.countries[0] ?? "IT";

  return (
    <main className="flex min-h-screen flex-col">
      <div className="mx-auto mt-4 w-full max-w-2xl px-5">
        <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-4">
          <p className="text-sm text-amber-200">
            This itinerary was shared with you. You can view it but not edit it.
          </p>
        </div>
      </div>
      <ItineraryView
        tripId={shared.trip.id}
        initialDays={shared.days}
        engineModel="shared"
        events={[]}
        cityCoords={{}}
        headline={{
          start: t.startDate,
          end: t.endDate,
          groupSize: t.groupSize,
          countryName: countryFlavor(primaryCode).name,
          countryCode: primaryCode,
        }}
      />
    </main>
  );
}
