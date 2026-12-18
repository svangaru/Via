import type { Itinerary } from "@via/core/itinerary/schema";
import type { ExperienceContext, Preferences, TripInput } from "@via/core/types";
import { dbToTripInput } from "@via/db/trip-mapping";
import { loadActiveItinerary, setDayAlternates } from "@via/db/persist";
import { cachedGroundingContext } from "@via/integrations/cache";
import { backupsForTrip } from "@via/ml/flex";
import { scorePlaces, type ScoredPlace } from "@via/ml/scoring";
import { HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { assertNotWriting } from "@/server/writing";
import { groupPlanning, withoutVotedOut, planningTrip } from "@/server/group";

/**
 * Shared loading for slot changes (phase 5.5). Every change needs an editor
 * (the server refuses viewers, whatever the page shows), the current version,
 * the catalog without places the group voted out, and the planner's scores.
 */

/** The planner's scores for this trip, best first. */
export function scoredCatalog(trip: TripInput, prefs: Preferences, experiences: ExperienceContext[]): ScoredPlace[] {
  return scorePlaces(experiences, prefs, trip);
}

/**
 * Saves 1–2 backups per slot on the trip's current version (phase 5.7: when
 * it's confirmed, so only trips people are taking store them; they load with
 * the Today view, with no request). Never throws: confirming has happened.
 */
export async function saveBackups(trip: Awaited<ReturnType<typeof loadTripAs>>): Promise<void> {
  try {
    const active = await loadActiveItinerary(trip.id);
    if (!active) return;
    const group = await groupPlanning(trip.id, trip.preferences);
    const tripInput = planningTrip(dbToTripInput(trip, trip.preferences), group);
    const { experiences } = await cachedGroundingContext(tripInput.countries, tripInput.startDate, tripInput.endDate);
    const scored = scoredCatalog(tripInput, group.prefs, withoutVotedOut(experiences, group.out));
    const backups = backupsForTrip(active.days, scored);
    await setDayAlternates(active.itineraryId, backups);
  } catch (err) {
    console.error("[backups] could not save:", err instanceof Error ? err.message : err);
  }
}

export async function loadFlex(userId: string, tripId: string) {
  const trip = await loadTripAs(userId, tripId, "editor");
  // Phase 5.7: editing waits while Claude writes the plan's details.
  await assertNotWriting(tripId);
  const active = await loadActiveItinerary(tripId);
  if (!active) throw new HttpError(404, "No itinerary yet");
  const group = await groupPlanning(tripId, trip.preferences);
  const tripInput = planningTrip(dbToTripInput(trip, trip.preferences), group);
  const { experiences: all, events } = await cachedGroundingContext(tripInput.countries, tripInput.startDate, tripInput.endDate);
  const experiences = withoutVotedOut(all, group.out);
  const scored = scoredCatalog(tripInput, group.prefs, experiences);
  return {
    trip,
    active,
    tripInput,
    prefs: group.prefs,
    /** Everything in the catalog (for saving links: voted-out places may still be in the trip). */
    allExperiences: all,
    experiences,
    events,
    catalog: new Map(all.map((e) => [e.name, e])),
    scored,
  };
}

export function findDay(days: Itinerary, dayNumber: number) {
  const day = days.find((d) => d.day_number === dayNumber);
  if (!day) throw new HttpError(404, "Day not found");
  return day;
}

export function replaceDays(days: Itinerary, ...changed: Itinerary): Itinerary {
  const byNumber = new Map(changed.map((d) => [d.day_number, d]));
  return days.map((d) => byNumber.get(d.day_number) ?? d);
}
