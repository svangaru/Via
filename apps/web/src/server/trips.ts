import { prisma } from "@via/db/client";
import { prefsToDb, accomStyleToTravelStyle } from "@via/db/trip-mapping";
import type { SaveTripBody } from "@via/core/api/schemas";
import { hasRole, isTripRole, type TripRole } from "@via/core/roles";
import { HttpError } from "@/server/session";
import { levelForDaily } from "@via/core/budget-level";
import { decideTripAccess, type TripAccess } from "@via/core/trip-access";

/**
 * Upserts a draft trip and its preferences for a user. The wizard calls this as
 * the user advances, passing the same tripId once one exists. Returns the trip id.
 */
export async function saveDraftTrip(
  userId: string,
  body: SaveTripBody,
  tripId?: string,
): Promise<string> {
  const { trip, prefs } = body;
  const endCity = trip.returnTrip ? trip.startCity : trip.endCity || trip.startCity;
  const primaryCountry = trip.countries[0] ?? "IT";

  const tripData = {
    tripName: `${trip.countries.join(", ")} · ${trip.startDate}`,
    startDate: new Date(trip.startDate),
    endDate: new Date(trip.endDate),
    startCity: trip.startCity,
    startCountry: primaryCountry,
    endCity,
    endCountry: primaryCountry,
    countries: trip.countries,
    originAirport: trip.originAirport || null,
    arrivalAirport: trip.arrivalAirport || null,
    flightCode: trip.flightCode || null,
    arrivalTime: trip.arrivalTime || null,
    departureTime: trip.departureTime || null,
  };

  const prefData = {
    ...prefsToDb(prefs),
    budgetPerDayUsd: trip.budget,
    travelStyle: accomStyleToTravelStyle(prefs.accomStyle),
    groupSize: trip.groupSize,
    hasKids: trip.groupType === "Family with kids",
    mobilityNeeds: trip.mobility,
    dietaryRestrictions: trip.dietary,
  };

  if (tripId) {
    // The owner and editors change the trip; anyone else gets a new draft of their own.
    if (hasRole(await tripRole(userId, tripId), "editor")) {
      // Group trips keep the name the organizer gave them (phase 5.6).
      const current = await prisma.trip.findUnique({
        where: { id: tripId },
        select: { groupStage: true, preferences: { select: { budgetPerDayUsd: true } } },
      });
      const { tripName, ...rest } = tripData;
      // Group trips (phase 5): a daily budget changed in the planner becomes the
      // trip's budget level; left as it was, the group's level still applies.
      const before = current?.preferences?.budgetPerDayUsd;
      const budgetChanged = !!current?.groupStage && (before == null || Number(before) !== trip.budget);
      const groupData = current?.groupStage ? { ...rest, ...(budgetChanged ? { budgetLevel: levelForDaily(trip.budget) } : {}) } : null;
      await prisma.trip.update({ where: { id: tripId }, data: groupData ?? { tripName, ...rest } });
      await prisma.tripPreference.upsert({
        where: { tripId },
        create: { tripId, ...prefData },
        update: prefData,
      });
      return tripId;
    }
  }

  const created = await prisma.trip.create({
    data: {
      ...tripData,
      status: "draft",
      createdBy: userId,
      preferences: { create: prefData },
    },
  });
  return created.id;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The user's role on a trip: owner (created it), a collaborator's role, or null. */
export async function tripRole(userId: string, tripId: string): Promise<TripRole | null> {
  if (!UUID.test(tripId)) return null;
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: { createdBy: true, collaborators: { where: { userId }, select: { role: true } } },
  });
  if (!trip) return null;
  if (trip.createdBy === userId) return "owner";
  const role = trip.collaborators[0]?.role;
  return isTripRole(role) && role !== "owner" ? role : null;
}

/**
 * Loads a trip with preferences for someone with at least `needed` on it.
 * Prisma bypasses RLS, so this is the access check. Throws 404 for people who
 * aren't on the trip (so its existence isn't revealed) and 403 for members
 * whose role is too low.
 */
export async function loadTripAs(userId: string, tripId: string, needed: TripRole = "viewer") {
  if (!UUID.test(tripId)) throw new HttpError(404, "Trip not found");
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: { preferences: true, collaborators: { where: { userId }, select: { role: true } } },
  });
  if (!trip) throw new HttpError(404, "Trip not found");
  const member = trip.collaborators[0]?.role;
  const role: TripRole | null =
    trip.createdBy === userId ? "owner" : isTripRole(member) && member !== "owner" ? member : null;
  if (!role) throw new HttpError(404, "Trip not found");
  if (!hasRole(role, needed)) {
    throw new HttpError(403, needed === "owner" ? "Only the trip's owner can do that" : "You can view this trip but not change it");
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { collaborators, ...rest } = trip;
  return { ...rest, role };
}

/** Lists a user's trips (newest first) for the dashboard. */
export async function listTrips(userId: string) {
  return prisma.trip.findMany({
    where: { createdBy: userId },
    orderBy: { createdAt: "desc" },
    include: { preferences: true },
  });
}

/**
 * What a trip or group link shows someone who can't open it (phase 5.7):
 * former members learn it was deleted, or that they were removed or left;
 * anyone else gets "outsider", the same whether the trip exists, was deleted
 * or never existed. API routes keep answering 404 to all of them.
 */
export async function tripAccess(userId: string, tripId: string): Promise<TripAccess> {
  if (!UUID.test(tripId)) return { kind: "outsider" };
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: {
      createdBy: true,
      collaborators: { where: { userId }, select: { role: true } },
      departures: { where: { userId }, select: { reason: true } },
    },
  });
  const deleted = trip ? null : await prisma.deletedTrip.findUnique({ where: { id: tripId } });
  const reason = trip?.departures[0]?.reason;
  return decideTripAccess({
    userId,
    exists: !!trip,
    member: !!trip && (trip.createdBy === userId || trip.collaborators.length > 0),
    departure: reason === "removed" || reason === "left" ? reason : null,
    deleted: deleted && {
      tripName: deleted.tripName,
      organizerFirstName: deleted.organizerFirstName,
      deletedAt: deleted.deletedAt.toISOString(),
      memberIds: deleted.memberIds,
    },
  });
}
