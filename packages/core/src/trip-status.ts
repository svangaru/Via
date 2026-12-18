/**
 * Where a trip sits on the profile page. Pure: the caller passes "now".
 *
 * - draft: planned in the wizard but never generated
 * - past: generated, and the end date is over in the trip's own time zone
 * - upcoming: generated, and still to come or under way
 */
export type TripGroup = "upcoming" | "past" | "draft";

/** Today's calendar date (YYYY-MM-DD) in an IANA zone. Falls back to UTC for an unknown zone. */
export function todayInZone(timeZone: string, now: Date = new Date()): string {
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  try {
    return fmt(timeZone);
  } catch {
    return fmt("UTC");
  }
}

/** A trip has ended once its end date is before today where it ends. */
export function tripHasEnded(
  endDate: string,
  timeZone: string,
  now: Date = new Date(),
): boolean {
  return endDate < todayInZone(timeZone, now);
}

export function tripGroup(
  trip: { endDate: string; hasItinerary: boolean; timeZone: string },
  now: Date = new Date(),
): TripGroup {
  if (!trip.hasItinerary) return "draft";
  return tripHasEnded(trip.endDate, trip.timeZone, now) ? "past" : "upcoming";
}

/** New dates for a duplicated trip: same length, starting on `startDate`. */
export function shiftTripDates(
  original: { startDate: string; endDate: string },
  startDate: string,
): { startDate: string; endDate: string } {
  const day = 86_400_000;
  const length = Math.round(
    (Date.parse(original.endDate) - Date.parse(original.startDate)) / day,
  );
  const end = new Date(Date.parse(startDate) + length * day)
    .toISOString()
    .slice(0, 10);
  return { startDate, endDate: end };
}

/**
 * Upcoming trips on the profile (phase 5.7): confirmed ones first, each part
 * soonest first. Stable, so ties keep their order.
 */
export function upcomingOrder<T extends { status: string; startDate: string }>(trips: T[]): T[] {
  const rank = (t: T) => (t.status === "confirmed" ? 0 : 1);
  return [...trips].sort((a, b) => rank(a) - rank(b) || a.startDate.localeCompare(b.startDate));
}
