/**
 * Rule-based experience scoring system.
 * Scores experiences based on user preferences, popularity, seasonality, and cost.
 * Layer 1 of the hybrid cascade: deterministic, fast ($0).
 */

import { CATEGORY_TO_PREF, PREF_DEFAULT, PREF_MAX, PrefKey } from "@via/core/constants";
import type { CountryExperience } from "@via/db/types";
import type { ExperienceContext, Preferences, TripInput } from "@via/core/types";

export interface ScoredExperience extends CountryExperience {
  score: number;
  scoreBreakdown: {
    preferenceMatch: number;
    popularcity: number;
    seasonalityBonus: number;
    costPenalty: number;
  };
}

/**
 * Score a single experience based on user preferences and metadata.
 * Score range: 0–100 (higher is better).
 *
 * Components:
 * - Preference match (0–50): how well the category aligns with sliders
 * - Popularity (0–25): inherent popularity score from the DB
 * - Seasonality (0–15): bonus if experience is in-season
 * - Cost penalty (0–40): reduced score for expensive experiences if user is budget-conscious
 */
export function scoreExperience(
  experience: CountryExperience,
  prefs: Preferences,
  tripStartDate: string,
): ScoredExperience {
  const category = experience.category as keyof typeof CATEGORY_TO_PREF;
  const prefKey = CATEGORY_TO_PREF[category];

  // 1. Preference match: which slider applies to this category?
  const preferenceWeight = prefKey ? (prefs[prefKey as PrefKey] ?? PREF_DEFAULT) : PREF_DEFAULT;
  const preferenceScore = (preferenceWeight / PREF_MAX) * 50;

  // 2. Popularity bonus (0–25): normalize the DB's popularity_score (0–10) to 0–25
  const popularityScore = (Number(experience.popularityScore) / 10) * 25;

  // 3. Seasonality bonus (0–15): is the trip month one of the experience's best
  // months? Falls back to the older month-name bestSeason column.
  let seasonalityBonus = 0;
  const tripMonth = parseInt(tripStartDate.split("-")[1]);
  if (experience.bestMonths && experience.bestMonths.length > 0) {
    if (experience.bestMonths.includes(tripMonth)) seasonalityBonus = 15;
  } else if (experience.bestSeason && experience.bestSeason.length > 0) {
    const inSeason = experience.bestSeason.some((season) => {
      // Assume bestSeason is like "June", "July", etc.; convert to month number
      const monthNames = [
        "january",
        "february",
        "march",
        "april",
        "may",
        "june",
        "july",
        "august",
        "september",
        "october",
        "november",
        "december",
      ];
      const seasonMonth = monthNames.indexOf(season.toLowerCase()) + 1;
      return seasonMonth === tripMonth;
    });
    if (inSeason) seasonalityBonus = 15;
  }

  // 4. Cost penalty: penalize expensive experiences if user is budget-conscious
  const costSensitivity = prefs.minCost ?? PREF_DEFAULT; // 0–10; 10 = maximize savings
  const expCost = Number(experience.avgCostUsd) || 0;
  const costPenalty = (costSensitivity / PREF_MAX) * Math.min(40, (expCost / 200) * 40); // cap at 40

  // 5. Accessibility bonus (optional): slight bump for highly accessible experiences
  const accessibility = Number(experience.accessibility) || 5;
  const accessibilityBonus = (accessibility / 10) * 5; // up to 5 pts

  const totalScore = Math.min(
    100,
    preferenceScore + popularityScore + seasonalityBonus + accessibilityBonus - costPenalty,
  );

  return {
    ...experience,
    score: totalScore,
    scoreBreakdown: {
      preferenceMatch: preferenceScore,
      popularcity: popularityScore,
      seasonalityBonus,
      costPenalty,
    },
  };
}

/**
 * Score a batch of experiences and return sorted (highest first).
 */
export function scoreExperiences(
  experiences: CountryExperience[],
  prefs: Preferences,
  tripStartDate: string,
): ScoredExperience[] {
  return experiences
    .map((exp) => scoreExperience(exp, prefs, tripStartDate))
    .sort((a, b) => b.score - a.score);
}

/**
 * Group scored experiences by city and pick the top N per city.
 * Used to distribute activities across cities and avoid clustering.
 */
export function pickTopPerCity(
  scored: ScoredExperience[],
  topPerCity: number = 3,
): Map<string, ScoredExperience[]> {
  const byCity = new Map<string, ScoredExperience[]>();
  for (const exp of scored) {
    if (!byCity.has(exp.locationCity)) byCity.set(exp.locationCity, []);
    const cityExps = byCity.get(exp.locationCity)!;
    if (cityExps.length < topPerCity) cityExps.push(exp);
  }
  return byCity;
}

/**
 * Calculate the quality score of a generated itinerary (0–10).
 * Used to decide whether to escalate to Claude refinement.
 *
 * Quality metrics:
 * - Average experience score (weighted 0.4)
 * - Coverage variety (different categories; 0.3)
 * - City distribution (3+ cities is ideal; 0.3)
 */
export function calculateItineraryQuality(
  days: Array<{ experiences: ScoredExperience[] }>,
): number {
  if (!days.length) return 0;

  // 1. Average experience score (0–10)
  const allExps = days.flatMap((d) => d.experiences);
  const avgScore = allExps.length ? allExps.reduce((s, e) => s + e.score, 0) / allExps.length / 10 : 0;

  // 2. Category variety (0–10; 10 = all 11 categories represented)
  const categories = new Set(allExps.map((e) => e.category));
  const varietyScore = (categories.size / 11) * 10;

  // 3. City distribution (0–10; 10 = 3+ cities)
  const cities = new Set(allExps.map((e) => e.locationCity));
  const cityScore = Math.min(10, (cities.size / 3) * 10);

  return (avgScore * 0.4 + varietyScore * 0.3 + cityScore * 0.3);
}

// ── Planner scoring ────────────────────────────────────────────────────────
// The trip planner works on the grounding rows the web app already loads
// (ExperienceContext), so it scores those directly with the same components as
// scoreExperience, plus the trip's own constraints.


export interface ScoredPlace extends ExperienceContext {
  score: number;
}

/**
 * Score one place for one trip, 0–100. Same parts as scoreExperience
 * (preference match, popularity, season, cost), plus:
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
