/**
 * Three plans to choose from (phase 4.5).
 *
 * The planner builds a balanced plan, then one with fewer bases at a slower
 * pace and one with more bases at a faster pace. Every plan must differ from
 * the others (and from any the traveler already turned down) in at least one
 * city or in the days spent in a city: when a variant's settings give a route
 * already shown, the search skips it and takes the next best.
 *
 * Cards are built from the plan alone (no Claude call) and carry plain facts,
 * never labels like "Relaxed", so a choice reflects the plan itself.
 */

import type { Preferences } from "@via/core/types";
import { buildPlan, planToItinerary, type PlanInput, type PlanVariant, type TripPlan } from "./planner";

export type VariantName = "fewer" | "balanced" | "more";

export interface PlanOption {
  variant: VariantName;
  /** The settings that produced it (pace and base limits; exclusions left out). */
  settings: { pace: number; minBases?: number; maxBases?: number };
  plan: TripPlan;
}

const clampPace = (p: number) => Math.max(0, Math.min(10, p));

/** Bases in a plan, not counting a return to the start. */
export function baseCount(plan: TripPlan): number {
  return plan.stops.filter((s) => !s.isReturn).length;
}

/**
 * Up to three distinct plans: balanced first, then fewer and more bases.
 * `exclude` holds signatures of plans already shown and turned down. Returns
 * fewer than three when the trip has fewer distinct routes (a 2-day trip,
 * one city).
 */
export function planOptions(input: PlanInput, exclude: Iterable<string> = []): PlanOption[] {
  const seen = new Set(exclude);
  const options: PlanOption[] = [];
  const pace = input.prefs.pace ?? 5;

  const tryVariant = (variant: VariantName, candidates: PlanVariant[]) => {
    for (const c of candidates) {
      if (c.minBases !== undefined && c.maxBases !== undefined && c.minBases > c.maxBases) continue;
      if (c.maxBases !== undefined && c.maxBases < 1) continue;
      const plan = buildPlan(input, { ...c, exclude: seen });
      if (!plan || plan.days.length === 0 || seen.has(plan.signature)) continue;
      seen.add(plan.signature);
      const settings: PlanOption["settings"] = { pace: c.pace ?? pace };
      if (c.minBases !== undefined) settings.minBases = c.minBases;
      if (c.maxBases !== undefined) settings.maxBases = c.maxBases;
      options.push({ variant, settings, plan });
      return plan;
    }
    return null;
  };

  const balanced = tryVariant("balanced", [{}]);
  if (!balanced) return options;
  const bases = baseCount(balanced);
  const slower = clampPace(pace - 2);
  const faster = clampPace(pace + 2);

  // Each list ends with plain settings, so with the exclusions it falls back
  // to the next-best route rather than giving up.
  tryVariant("fewer", [
    { pace: slower, maxBases: bases - 1 },
    { pace: slower },
    { maxBases: bases - 1 },
    {},
  ]);
  tryVariant("more", [
    { pace: faster, minBases: bases + 1 },
    { pace: faster },
    { minBases: bases + 1 },
    {},
  ]);
  return options;
}

export interface CardStop {
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
  days: number;
  /** Nights spent there (the last stop's departure day adds none). */
  nights: number;
  /** The best places planned there, by score. */
  highlights: string[];
}

export interface PlanCard {
  stops: CardStop[];
  totalDays: number;
  /** Door-to-door hours between cities (not the flights home). */
  travelHours: number;
  moves: number;
  places: number;
  /** Sum of the planner's daily totals (activities, stays, travel), USD. */
  estCostUsd: number;
}

/** What the traveler compares: route, nights, highlights, travel and cost. */
export function planCard(plan: TripPlan, prefs: Preferences): PlanCard {
  const itinerary = planToItinerary(plan, prefs);
  const placeIds = new Set<string>();
  const stops = plan.stops.map((stop, i) => {
    const last = i === plan.stops.length - 1;
    const days = plan.days.filter((d) => d.dayNumber >= stop.firstDay && d.dayNumber < stop.firstDay + stop.days);
    const places = days
      .flatMap((d) => [d.slots.morning, d.slots.afternoon, d.slots.evening])
      .map((s) => s.place)
      .filter((p): p is NonNullable<typeof p> => !!p)
      .filter((p, j, all) => all.findIndex((q) => q.id === p.id) === j);
    for (const p of places) placeIds.add(p.id);
    return {
      city: stop.city,
      countryCode: stop.countryCode,
      lat: stop.lat,
      lng: stop.lng,
      days: stop.days,
      nights: last ? stop.days - 1 : stop.days,
      highlights: [...places].sort((a, b) => b.score - a.score).slice(0, 3).map((p) => p.name),
    };
  });
  return {
    stops,
    totalDays: plan.totalDays,
    travelHours: plan.travelHours,
    moves: Math.max(0, plan.stops.length - 1),
    places: placeIds.size,
    estCostUsd: Math.round(itinerary.reduce((sum, d) => sum + d.daily_total_cost_usd, 0)),
  };
}

/** The plan without its shortlist, for storing (the shortlist is the whole scored catalog). */
export function storablePlan(plan: TripPlan): TripPlan {
  return { ...plan, shortlist: [] };
}

/** A stored plan, if it still has the shape the writer and the cards need. */
export function asTripPlan(value: unknown): TripPlan | undefined {
  const p = value as Partial<TripPlan> | null;
  if (!p || !Array.isArray(p.days) || !Array.isArray(p.stops) || p.days.length === 0) return undefined;
  return { ...(p as TripPlan), shortlist: [], notes: p.notes ?? [] };
}
