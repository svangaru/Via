import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { hasRole } from "@via/core/roles";
import { loadPeople } from "@/server/people";
import { PeoplePanel } from "@/components/itinerary/PeoplePanel";
import { MySliders } from "@/components/itinerary/MySliders";
import { loadGroupView } from "@/server/group";
import { loadActiveItinerary, listItineraryVersions } from "@via/db/persist";
import { VersionBar } from "@/components/itinerary/VersionBar";
import { cachedGroundingContext } from "@via/integrations/cache";
import { dbToTripInput } from "@via/db/trip-mapping";
import { countryFlavor } from "@via/core/constants";
import { bookingIndex } from "@via/core/itinerary/booking";
import { suggestSwap, usedPlaceNames, type SwapSuggestion } from "@via/core/weather-swap";
import { ItineraryView } from "@/components/itinerary/ItineraryView";
import { SiteHeader } from "@/components/ui/SiteHeader";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { version?: string };
}) {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/signin?callbackUrl=/trip/" + params.id);

  const trip = await loadTripAs(userId, params.id).catch(() => null);
  if (!trip) redirect("/");
  const canEdit = hasRole(trip.role, "editor");

  const versionId = searchParams.version && /^[0-9a-f-]{36}$/i.test(searchParams.version) ? searchParams.version : undefined;
  const [active, versions] = await Promise.all([
    loadActiveItinerary(params.id, versionId),
    listItineraryVersions(params.id),
  ]);
  // Never generated: reopen it in the wizard (viewers have nothing to see yet).
  if (!active) redirect(versionId ? `/trip/${params.id}` : canEdit ? `/plan?trip=${params.id}` : "/profile");
  const viewingOld = versions.some((v) => v.id === active.itineraryId && !v.isActive);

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

  // Weather swaps on offer (the current version only: older ones are read-only).
  const swaps: Record<number, SwapSuggestion> = {};
  if (!viewingOld && canEdit) {
    const used = usedPlaceNames(active.days);
    for (const d of active.days) {
      const s = suggestSwap(d, experiences, used);
      if (s) swaps[d.day_number] = s;
    }
  }

  const [people, group] = await Promise.all([
    loadPeople(params.id, userId, trip.role),
    viewingOld
      ? Promise.resolve(null)
      : loadGroupView({ tripId: params.id, userId, preferences: trip.preferences, days: active.days, experiences }),
  ]);
  const primaryCode = tripInput.countries[0] ?? "IT";
  const flavor = countryFlavor(primaryCode);

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      {versions.length > 1 && (
        <VersionBar tripId={params.id} versions={versions} viewingId={active.itineraryId} canEdit={canEdit} />
      )}
      <ItineraryView
        key={active.itineraryId}
        readOnly={viewingOld || !canEdit}
        group={group}
        isOwner={trip.role === "owner"}
        tripId={params.id}
        initialDays={active.days}
        events={events}
        cityCoords={cityCoords}
        mapboxToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN || null}
        bookings={bookingIndex(experiences)}
        timezones={active.timezones}
        swaps={swaps}
        headline={{
          start: tripInput.startDate,
          end: tripInput.endDate,
          groupSize: tripInput.groupSize,
          countryName: flavor.name,
          countryCode: primaryCode,
        }}
      />
      {group && (
        <MySliders tripId={params.id} initial={group.mySliders} base={group.baseSliders} voices={group.voices} />
      )}
      <PeoplePanel tripId={params.id} initial={people} />
    </main>
  );
}
