import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { todayDay, todayIso } from "@via/core/dates";
import { inForecastWindow } from "@via/core/weather";
import { getCurrentUserId } from "@/server/session";
import { loadTripAs, tripAccess } from "@/server/trips";
import { AccessMessage } from "@/components/trip/AccessMessages";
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
import type { SwapSuggestion } from "@via/core/weather-swap";
import { loadTripAlerts } from "@/server/trip-alerts";
import { BookByReminders } from "@/components/itinerary/BookByReminders";
import { LiveRefresh } from "@/components/itinerary/LiveRefresh";
import { WritingBanner } from "@/components/itinerary/WritingBanner";
import { stillWriting } from "@via/core/plan-status";
import { PlanStatusBar } from "@/components/itinerary/PlanStatusBar";
import { loadPlanStatus } from "@/server/plan-status";
import { canConfirmPlan, canUndoConfirm } from "@via/core/roles";
import { ItineraryView } from "@/components/itinerary/ItineraryView";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { prisma } from "@via/db/client";
import { flightEstimateUsd, googleFlightsUrl, haversineKm, personCost } from "@via/core/group-trip";
import { homeAirportPoint } from "@via/core/home-airports";
import { cityPoints } from "@via/integrations/weather";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { version?: string; view?: string };
}) {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/signin?callbackUrl=/trip/" + params.id);

  const trip = await loadTripAs(userId, params.id).catch(() => null);
  if (!trip) {
    // Phase 5.7: former members are told the trip was deleted, or that they
    // were removed or left; anyone else gets the same "not on this trip" page,
    // whether the trip exists or not.
    const [access, me] = await Promise.all([
      tripAccess(userId, params.id),
      prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    ]);
    if (access.kind === "member") throw new Error("Could not load this trip. Try again");
    return <AccessMessage access={access} email={me?.email ?? null} returnTo={`/trip/${params.id}`} />;
  }
  const canEdit = hasRole(trip.role, "editor");

  const versionId = searchParams.version && /^[0-9a-f-]{36}$/i.test(searchParams.version) ? searchParams.version : undefined;
  const [active, versions] = await Promise.all([
    loadActiveItinerary(params.id, versionId),
    listItineraryVersions(params.id),
  ]);
  // Group trips still gathering dates, a destination or votes live on the group page.
  if (!active && trip.groupStage && !versionId) redirect(`/group/${params.id}`);
  // Never generated: reopen it in the wizard (viewers have nothing to see yet).
  if (!active) redirect(versionId ? `/trip/${params.id}` : canEdit ? `/plan?trip=${params.id}` : "/profile");
  const viewingOld = versions.some((v) => v.id === active.itineraryId && !v.isActive);
  // Phase 5.7: Claude is still writing this planner draft; editing waits.
  const writing = !viewingOld && stillWriting(active.writingSince);
  // Phase 5.7: on a confirmed trip's days, phones open the Today view (the
  // full itinerary stays one tap away, with ?view=full).
  const onTripDay = trip.status === "confirmed" && !viewingOld && !!todayDay(active.days, active.timezones);
  const phone = /Mobi|Android|iPhone/i.test(headers().get("user-agent") ?? "");
  if (onTripDay && phone && searchParams.view !== "full") redirect(`/trip/${params.id}/today`);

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

  // Weather swaps and book-by reminders (the current version only: older
  // ones are read-only). Everyone sees them; editors and the owner decide swaps.
  const alerts = viewingOld
    ? null
    : await loadTripAlerts({
        tripId: params.id,
        days: active.days,
        experiences,
        timezone: active.timezones[active.days[0]?.day_number ?? 1] ?? "UTC",
        confirmed: trip.status === "confirmed",
      });
  const swaps: Record<number, SwapSuggestion> = alerts?.swaps ?? {};

  const [people, group] = await Promise.all([
    loadPeople(params.id, userId, trip.role),
    viewingOld
      ? Promise.resolve(null)
      : loadGroupView({ tripId: params.id, userId, preferences: trip.preferences, days: active.days, experiences }),
  ]);
  // Find flights (phase 5.6): from this person's home airport (the creator's
  // departing airport when they haven't set one) to the trip's arrival airport.
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { homeAirport: true } });
  const home = me?.homeAirport ?? (trip.createdBy === userId ? trip.originAirport : null);
  const flightsUrl = googleFlightsUrl({
    from: home,
    to: trip.arrivalAirport,
    toCity: active.days[0]?.city ?? trip.startCity,
    depart: tripInput.startDate,
    return: tripInput.endDate,
  });
  // Group trips: each person's share, with their own flight estimate.
  let share: ReturnType<typeof personCost> | null = null;
  if (trip.groupStage) {
    const point = cityPoints(experiences).get(active.days[0]?.city ?? "");
    const from = homeAirportPoint(home);
    share = personCost(active.days, from && point ? flightEstimateUsd(haversineKm(from, point)) : null);
  }

  const plan = await loadPlanStatus(trip);
  // Phase 5.7: only confirmed trips get daily forecasts; say so when it matters.
  const todayUtc = todayIso();
  const forecastNotice =
    !plan.confirmed && !viewingOld && trip.status !== "completed" && active.days.some((d) => inForecastWindow(d.date, todayUtc));
  const primaryCode = tripInput.countries[0] ?? "IT";
  const flavor = countryFlavor(primaryCode);

  return (
    <main className="min-h-screen bg-white">
      <LiveRefresh tripId={params.id} />
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      {versions.length > 1 && (
        <VersionBar tripId={params.id} versions={versions} viewingId={active.itineraryId} canEdit={canEdit} confirmed={plan.confirmed} />
      )}
      {writing && <WritingBanner />}
      {!viewingOld && (
        <PlanStatusBar
          writing={writing}
          tripId={params.id}
          {...plan}
          canConfirm={canConfirmPlan(trip.role, !!trip.groupStage) && trip.status !== "completed"}
          canUndo={canUndoConfirm(trip.role)}
          isGroup={!!trip.groupStage}
        />
      )}
      <div className="border-b border-line">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 text-[15px] md:px-10">
          <a href={flightsUrl} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">
            Find flights{home ? ` from ${home}` : ""} ↗
          </a>
          {onTripDay && (
            <a href={`/trip/${params.id}/today`} className="font-medium underline underline-offset-4">
              Today
            </a>
          )}
          {trip.groupStage && (
            <a href={`/group/${params.id}`} className="text-graphite-600 underline-offset-4 hover:text-ink hover:underline">
              Group page
            </a>
          )}
          {share && (
            <span className="text-graphite-600">
              Your share: about ${share.tripUsd.toLocaleString()}
              {share.flightUsd !== null ? ` + ~$${share.flightUsd.toLocaleString()} flights` : " (add a home airport on the group page for a flight estimate)"}
            </span>
          )}
        </div>
      </div>
      {alerts && alerts.bookBy.length > 0 && <BookByReminders items={alerts.bookBy} />}
      {forecastNotice && (
        <p className="border-b border-line bg-linen">
          <span className="mx-auto block max-w-[1280px] px-6 py-3 text-[15px] text-graphite-600 md:px-10">
            Confirm the plan to get forecast updates. Until then, weather notes stay as they were when the plan was made.
          </span>
        </p>
      )}
      <ItineraryView
        key={active.itineraryId}
        readOnly={viewingOld || !canEdit || writing}
        revision={writing ? "writing" : "written"}
        group={group}
        tripId={params.id}
        initialDays={active.days}
        events={events}
        cityCoords={cityCoords}
        mapboxToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN || null}
        bookings={bookingIndex(experiences)}
        timezones={active.timezones}
        swaps={swaps}
        canDecideSwaps={canEdit && !viewingOld && !writing}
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
