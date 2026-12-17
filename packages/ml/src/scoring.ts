/**
 * Place scoring for the trip planner: how well each curated place suits one
 * trip (sliders, popularity, season, cost, discovery), 0–100. Deterministic
 * and free; the planner builds routes and days from these scores.
 */

import { CATEGORY_TO_PREF, PREF_DEFAULT, PREF_MAX } from "@via/core/constants";
import type { ExperienceContext, Preferences, TripInput } from "@via/core/types";

export interface ScoredPlace extends ExperienceContext {
  score: number;
}

/**
 * Score one place for one trip, 0–100:
 * - preference match (0–50): the slider for the place's category
 * - popularity (0–25), in season (15), cost penalty (up to 40, by budget sensitivity)
 * - discovery slider: hidden gems up when it's high, iconic sights up when low
 * - out-of-season places are kept but pushed down (a last resort, not removed)
 * Returns null when the place must not be planned at all (kids, mobility).
 */
export function scorePlace(place: ExperienceContext, prefs: Preferences, trip: TripInput): number | null {
  const withKids = /kid|family/i.test(trip.groupType);
  if (withKids && place.kid_friendly === false) return null;
  if (trip.mobility && (place.effort === "strenuous" || place.wheelchair_accessible === false)) return null;

  const prefKey = CATEGORY_TO_PREF[place.category];
  const weight = prefKey ? (prefs[prefKey] ?? PREF_DEFAULT) : PREF_DEFAULT;
  // A slider at 0 means "leave this out": the place stays only as a last resort.
  const preference = (weight / PREF_MAX) * 50;
  const popularity = (place.popularity / 10) * 25;

  const month = Number(trip.startDate.slice(5, 7));
  const seasonal = !place.best_months?.length || place.best_months.includes(month);
  const season = seasonal ? 15 : 0;

  const costSensitivity = prefs.minCost ?? PREF_DEFAULT;
  const costPenalty = (costSensitivity / PREF_MAX) * Math.min(40, (place.cost_usd / 200) * 40);

  const tags = place.tags ?? [];
  const local = prefs.local ?? PREF_DEFAULT;
  let discovery = 0;
  if (local >= 7 && (tags.includes("hidden-gem") || tags.includes("local-favorite"))) discovery = 8;
  if (local <= 3 && tags.includes("iconic")) discovery = 8;

  let score = preference + popularity + season + discovery - costPenalty;
  if (weight === 0) score *= 0.2;
  if (!seasonal) score *= 0.4;
  return Math.max(0, Math.min(100, score));
}

/** Score and sort places for a trip, dropping the ones it must not include. */
export function scorePlaces(places: ExperienceContext[], prefs: Preferences, trip: TripInput): ScoredPlace[] {
  const out: ScoredPlace[] = [];
  for (const p of places) {
    const score = scorePlace(p, prefs, trip);
    if (score !== null) out.push({ ...p, score });
  }
  return out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
