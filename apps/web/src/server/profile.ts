import { prisma } from "@via/db/client";
import { toIsoDate } from "@via/core/dates";
import { countryFlavor } from "@via/core/constants";
import {
  shiftTripDates,
  tripGroup,
  type TripGroup,
} from "@via/core/trip-status";
import { isTripRole, type TripRole } from "@via/core/roles";
import { firstName } from "@via/core/plan-status";
import { PLANNING_INVITE_TTL_MS } from "@via/core/group-trip";
import { hashInviteToken } from "@/server/people";

export interface RouteStop {
  city: string;
  lat: number;
  lng: number;
}

export interface ProfileTrip {
  id: string;
  countries: { code: string; name: string }[];
  startDate: string;
  endDate: string;
  group: TripGroup;
  status: string;
  /** Cities in visiting order, with map points (empty for drafts). */
  stops: RouteStop[];
  days: number;
  createdAt: string;
  /** The user's role: owner for their own trips, else what they joined as. */
  role: TripRole;
  /** Who shared it (null for the user's own trips). */
  ownerName: string | null;
  /** Group trips (phase 5.6): the group's name and step. */
  groupTrip: { name: string; stage: string; datesPicked: boolean } | null;
}

/**
 * Every trip the user owns or has joined, grouped for the profile page. Only
 * each trip's current itinerary is read; older versions stay inside the trip.
 * Access is checked here (Prisma bypasses RLS): only trips the user created or
 * is a collaborator on load.
 */
export async function loadProfileTrips(
  userId: string,
  now: Date = new Date(),
): Promise<ProfileTrip[]> {
  const [trips, countryZones] = await Promise.all([
    prisma.trip.findMany({
      where: { OR: [{ createdBy: userId }, { collaborators: { some: { userId } } }] },
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        createdBy: true,
        creator: { select: { name: true, email: true } },
        collaborators: { where: { userId }, select: { role: true } },
        countries: true,
        startDate: true,
        endDate: true,
        status: true,
        createdAt: true,
        tripName: true,
        groupStage: true,
        datesPickedAt: true,
        itineraries: {
          where: { isActive: true },
          take: 1,
          select: {
            days: {
              orderBy: { dayNumber: "asc" },
              select: { city: true, timezone: true },
            },
          },
        },
      },
    }),
    prisma.country.findMany({ select: { code: true, timezone: true } }),
  ]);
  const zones = new Map(countryZones.map((c) => [c.code, c.timezone]));

  // Cities in visiting order per trip, then one query for all their map points.
  const routes = trips.map((t) => {
    const days = t.itineraries[0]?.days ?? [];
    const cities: string[] = [];
    for (const d of days)
      if (cities[cities.length - 1] !== d.city) cities.push(d.city);
    return { days, cities };
  });
  const allCities = [...new Set(routes.flatMap((r) => r.cities))];
  const points = allCities.length
    ? await prisma.countryExperience.groupBy({
        by: ["locationCity"],
        where: { locationCity: { in: allCities } },
        _avg: { locationLat: true, locationLng: true },
      })
    : [];
  const pointByCity = new Map(
    points.map((p) => [
      p.locationCity,
      { lat: Number(p._avg.locationLat), lng: Number(p._avg.locationLng) },
    ]),
  );

  const result = trips.map((t, i): ProfileTrip => {
    const { days, cities } = routes[i];
    const mine = t.createdBy === userId;
    const joined = t.collaborators[0]?.role;
    const endDate = toIsoDate(t.endDate);
    const timeZone =
      days[days.length - 1]?.timezone ??
      zones.get(t.countries[0] ?? "") ??
      "UTC";
    return {
      id: t.id,
      countries: t.countries.map((code) => ({
        code,
        name: countryFlavor(code).name,
      })),
      startDate: toIsoDate(t.startDate),
      endDate,
      group: tripGroup(
        { endDate, hasItinerary: days.length > 0, timeZone },
        now,
      ),
      status: t.status,
      stops: cities.flatMap((city) => {
        const p = pointByCity.get(city);
        return p ? [{ city, ...p }] : [];
      }),
      days: days.length,
      createdAt: t.createdAt.toISOString(),
      role: mine ? "owner" : isTripRole(joined) && joined !== "owner" ? joined : "viewer",
      ownerName: mine ? null : t.creator.name?.trim() || t.creator.email.split("@")[0],
      groupTrip: t.groupStage ? { name: t.tripName, stage: t.groupStage, datesPicked: !!t.datesPickedAt } : null,
    };
  });

  await markCompleted(result);
  return result;
}

/**
 * Trips whose end date has passed (in their own zone) become `completed`.
 * Runs when the profile loads, so no scheduled job is needed for it.
 */
async function markCompleted(trips: ProfileTrip[]): Promise<void> {
  const done = trips
    .filter((t) => t.group === "past" && t.status !== "completed")
    .map((t) => t.id);
  if (!done.length) return;
  await prisma.trip.updateMany({
    where: { id: { in: done } },
    data: { status: "completed" },
  });
  for (const t of trips) if (done.includes(t.id)) t.status = "completed";
}

/** Copies a trip and its sliders as a new draft with new dates (same length). */
export async function duplicateTrip(
  userId: string,
  tripId: string,
  startDate: string,
): Promise<string | null> {
  // Anyone on the trip may copy it; the copy is theirs alone.
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, OR: [{ createdBy: userId }, { collaborators: { some: { userId } } }] },
    include: { preferences: true },
  });
  if (!trip) return null;
  const dates = shiftTripDates(
    { startDate: toIsoDate(trip.startDate), endDate: toIsoDate(trip.endDate) },
    startDate,
  );

  /* eslint-disable @typescript-eslint/no-unused-vars */
  const {
    id,
    createdAt,
    updatedAt,
    shareToken,
    preferences,
    status,
    tripName,
    createdBy,
    isCollaborative,
    ...rest
  } = trip;
  const prefCopy = preferences
    ? (({ id: _id, tripId: _tripId, ...p }) => p)(preferences)
    : undefined;
  /* eslint-enable @typescript-eslint/no-unused-vars */

  const created = await prisma.trip.create({
    data: {
      ...rest,
      createdBy: userId,
      tripName: `${trip.countries.join(", ")} · ${dates.startDate}`,
      startDate: new Date(dates.startDate),
      endDate: new Date(dates.endDate),
      status: "draft",
      ...(prefCopy ? { preferences: { create: prefCopy } } : {}),
    },
  });
  return created.id;
}

/**
 * Deletes a trip the user owns (itineraries, days and answers cascade). A
 * small record stays (phase 5.7) so the people who were on it are told it was
 * deleted: its id, a name, the organizer's first name, when, who was on it,
 * and SHA-256 hashes of invite links that still worked. Nothing else.
 */
export async function deleteTrip(
  userId: string,
  tripId: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const trip = await tx.trip.findFirst({
      where: { id: tripId, createdBy: userId },
      select: {
        tripName: true,
        groupStage: true,
        countries: true,
        creator: { select: { name: true, email: true } },
        collaborators: { select: { userId: true } },
        invites: {
          where: { revokedAt: null, createdAt: { gt: new Date(Date.now() - PLANNING_INVITE_TTL_MS) } },
          select: { token: true },
        },
      },
    });
    if (!trip) return false;
    await tx.deletedTrip.upsert({
      where: { id: tripId },
      create: {
        id: tripId,
        tripName: deletedTripName(trip).slice(0, 200),
        organizerFirstName: firstName(trip.creator),
        memberIds: [...new Set([userId, ...trip.collaborators.map((c) => c.userId)])],
        inviteTokenHashes: trip.invites.map((i) => hashInviteToken(i.token)),
      },
      update: {},
    });
    await tx.trip.delete({ where: { id: tripId } });
    return true;
  }, { timeout: 15_000, maxWait: 10_000 });
}

/** A group trip keeps its name; an ordinary trip is named for where it went ("Italy trip"). */
function deletedTripName(trip: { tripName: string; groupStage: string | null; countries: string[] }): string {
  if (trip.groupStage) return trip.tripName;
  const names = trip.countries.map((c) => countryFlavor(c).name);
  return names.length ? `${names.join(" and ")} trip` : "Your trip";
}
