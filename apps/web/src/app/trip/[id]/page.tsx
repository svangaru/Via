import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { loadOwnedTrip } from "@/server/trips";
import { loadActiveItinerary } from "@via/db/persist";
import { cachedGroundingContext } from "@via/integrations/cache";
import { dbToTripInput } from "@via/db/trip-mapping";
import { countryFlavor } from "@via/core/constants";
import { bookingIndex } from "@via/core/itinerary/booking";
import { ItineraryView } from "@/components/itinerary/ItineraryView";
import { SiteHeader } from "@/components/ui/SiteHeader";

export const dynamic = "force-dynamic";

export default async function TripPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/signin?callbackUrl=/trip/" + params.id);

  const trip = await loadOwnedTrip(userId, params.id);
  if (!trip) redirect("/");

  const active = await loadActiveItinerary(params.id);
  if (!active) redirect("/plan");

  const tripInput = dbToTripInput(trip, trip.preferences);
  const { experiences, events } = await cachedGroundingContext(
    tripInput.countries,
    tripInput.startDate,
    tripInput.endDate,
  );

  const cityCoords: Record<string, { lat: number; lng: number }> = {};
  for (const e of experiences) {
    if (!(e.city in cityCoords)) cityCoords[e.city] = { lat: e.lat, lng: e.lng };
  }

  const primaryCode = tripInput.countries[0] ?? "IT";
  const flavor = countryFlavor(primaryCode);

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <ItineraryView
        tripId={params.id}
        initialDays={active.days}
        engineModel={active.engineModel}
        events={events}
        cityCoords={cityCoords}
        mapboxToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN || null}
        bookings={bookingIndex(experiences)}
        timezones={active.timezones}
        headline={{
          start: tripInput.startDate,
          end: tripInput.endDate,
          groupSize: tripInput.groupSize,
          countryName: flavor.name,
          countryCode: primaryCode,
        }}
      />
    </main>
  );
}
