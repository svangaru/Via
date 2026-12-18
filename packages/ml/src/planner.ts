/**
 * Trip planner: turns scored places into a day-by-day plan before any model is
 * called. Deterministic, free and instant; Claude later writes the trip from
 * this plan, and the plan rendered as an itinerary is the fallback when Claude
 * isn't used.
 *
 * Steps:
 * 1. Score every place for this trip (scoring.ts: preferences, season, cost,
 *    discovery style; kids and mobility filters).
 * 2. Group places into cities; a city's value is the sum of its best places.
 * 3. Choose how many bases from trip length and pace, then search every
 *    subset and order of the top cities for the route with the best value minus
 *    travel time, keeping the start (and end) city fixed.
 * 4. Share the days among the bases by what each extra day would add.
 * 5. Build each day: arrival and departure timing, travel days, pace, places
 *    in their best time of day, nearby places together, short day trips.
 *
 * No network or database access (see packages/ml/package.json).
 */

import { addDays, daysBetween, dateOverlaps } from "@via/core/dates";
import { countryFlavor } from "@via/core/constants";
import { cityStay } from "@via/core/stays";
import { groupTiming, nameList, partIndex, type GroupTiming } from "@via/core/group-trip";
import type { EventContext, ExperienceContext, Preferences, TripInput } from "@via/core/types";
import type { Itinerary, ItineraryDay } from "@via/core/itinerary/schema";
import { scorePlaces, type ScoredPlace } from "./scoring";

export type SlotName = "morning" | "afternoon" | "evening";
export const SLOTS: SlotName[] = ["morning", "afternoon", "evening"];

export type DayKind = "arrival" | "travel" | "full" | "departure" | "arrival-departure";

export interface PlannedCity {
  key: string;
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
  /** Scored places in this city, best first. */
  places: ScoredPlace[];
  /** Selection value: best places' scores, discounted after the first three. */
  value: number;
}

export interface PlannedStop {
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
  days: number;
  firstDay: number;
  /** True for the final stop of a return trip (back where it started). */
  isReturn: boolean;
}

export interface PlannedLeg {
  from: string;
  to: string;
  km: number;
  hours: number;
  mode: string;
}

export interface PlannedSlot {
  place: ScoredPlace | null;
  /** Shown when there is no place: travel, check-in, free time, dinner. */
  note: string | null;
  /** The morning's place runs on into the afternoon. */
  continued?: boolean;
  /** The place is outside the base city (a day trip). */
  dayTrip?: boolean;
}

export interface PlannedDay {
  dayNumber: number;
  date: string;
  city: string;
  countryCode: string;
  kind: DayKind;
  leg: PlannedLeg | null;
  slots: Record<SlotName, PlannedSlot>;
  events: EventContext[];
}

export interface TripPlan {
  totalDays: number;
  stops: PlannedStop[];
  days: PlannedDay[];
  travelHours: number;
  /** Every place that scored, best first (what the model may swap in). */
  shortlist: ScoredPlace[];
  /** Plain-language notes about choices the planner had to make. */
  notes: string[];
  /** Cities and days per stop, any order, e.g. "Florence:3|Rome:1|Rome:4" (tells plans apart). */
  signature: string;
}

export interface PlanInput {
  trip: TripInput;
  prefs: Preferences;
  experiences: ExperienceContext[];
  events: EventContext[];
  /** The group's net votes by place name (phase 5): below zero drops a place, above lifts it. */
  votes?: ReadonlyMap<string, number>;
}

/** Points a place gains per net up-vote, and the most it can gain. */
export const VOTE_BOOST = { perVote: 8, max: 20 };

function applyVotes(scored: ScoredPlace[], votes?: ReadonlyMap<string, number>): ScoredPlace[] {
  if (!votes?.size) return scored;
  return scored
    .filter((p) => (votes.get(p.name) ?? 0) >= 0)
    .map((p) => {
      const net = votes.get(p.name) ?? 0;
      return net > 0 ? { ...p, score: Math.min(100, p.score + Math.min(VOTE_BOOST.max, net * VOTE_BOOST.perVote)) } : p;
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// ── Geometry and travel ─────────────────────────────────────────────────────

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Places this far from a base can fill a day-trip morning. */
const DAY_TRIP_KM = 120;
/** Roads and rails are longer than straight lines. */
const ROUTE_FACTOR = 1.25;

/**
 * Estimates the trip between two cities: mode from the country's usual way of
 * getting around, flights only for long hops and only when flights are OK.
 */
export function estimateLeg(
  from: { city: string; countryCode: string; lat: number; lng: number },
  to: { city: string; countryCode: string; lat: number; lng: number },
  prefs: Preferences,
): PlannedLeg {
  const km = Math.round(distanceKm(from, to) * ROUTE_FACTOR);
  const usual = countryFlavor(from.countryCode).transportMode.toLowerCase();
  const avoidsFlights = (prefs.minFlights ?? 5) >= 7;

  const groundMode = usual.includes("flight") ? "bus or car" : usual;
  const groundHours = legHours(groundMode, km);
  // Fly when the ground trip is a long day (over 6 h) and far enough for a
  // flight to save time, unless the traveler avoids flying.
  const fly = !avoidsFlights && km >= 400 && groundHours > 6 && legHours("flight", km) < groundHours;
  const mode = fly ? "flight" : groundMode;
  let hours = fly ? legHours("flight", km) : groundHours;
  if (from.countryCode !== to.countryCode) hours += 1;

  return { from: from.city, to: to.city, km, hours: Math.round(hours * 10) / 10, mode };
}

/** Door-to-door hours by mode (flights include getting to and through airports). */
function legHours(mode: string, km: number): number {
  if (mode.includes("flight")) return 2.5 + km / 700;
  if (mode.includes("train")) return 0.5 + km / 110;
  if (mode.includes("ferry")) return 1 + km / 35;
  if (mode.includes("bus")) return 0.5 + km / 70;
  return km / 75;
}

/** Rough cost per person for a leg, USD. */
function legCost(leg: PlannedLeg): number {
  if (leg.mode.includes("flight")) return Math.round(60 + leg.km * 0.08);
  if (leg.mode.includes("train")) return Math.round(leg.km * 0.12);
  if (leg.mode.includes("ferry")) return Math.round(15 + leg.km * 0.15);
  if (leg.mode.includes("bus")) return Math.round(leg.km * 0.07);
  return Math.round(leg.km * 0.15);
}

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ── Places and cities ───────────────────────────────────────────────────────

const EVENING_CATEGORIES = new Set(["nightlife", "music", "concert", "food", "food_festival"]);
const MORNING_CATEGORIES = new Set(["hike", "nature", "adventure", "wildlife", "waterfall"]);

export function isEveningPlace(p: ExperienceContext): boolean {
  const times = p.best_time_of_day ?? [];
  if (times.includes("evening") || times.includes("night")) return true;
  if (times.length > 0) return false;
  return EVENING_CATEGORIES.has(p.category);
}

export function isNightOnly(p: ExperienceContext): boolean {
  return p.category === "nightlife";
}

/** How well a place suits a slot, added to its score. */
export function slotFit(p: ExperienceContext, slot: SlotName): number {
  const times = p.best_time_of_day ?? [];
  let fit = times.includes(slot) ? 10 : 0;
  if (slot === "morning" && MORNING_CATEGORIES.has(p.category)) fit += 5;
  if (slot === "afternoon" && p.category === "wellness") fit += 3;
  if (slot === "evening" && EVENING_CATEGORIES.has(p.category)) fit += 4;
  return fit;
}

function cityValue(places: ScoredPlace[]): number {
  return places.slice(0, 6).reduce((sum, p, i) => sum + p.score * (i < 3 ? 1 : 0.5), 0);
}

export function groupIntoCities(scored: ScoredPlace[], fallbackCountry: string): PlannedCity[] {
  const byKey = new Map<string, ScoredPlace[]>();
  for (const p of scored) {
    const cc = p.country_code ?? fallbackCountry;
    const key = `${cc}:${normalize(p.city)}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key)!.push(p);
  }
  return Array.from(byKey.entries()).map(([key, places]) => ({
    key,
    city: places[0].city,
    countryCode: places[0].country_code ?? fallbackCountry,
    lat: places.reduce((s, p) => s + p.lat, 0) / places.length,
    lng: places.reduce((s, p) => s + p.lng, 0) / places.length,
    places,
    value: cityValue(places),
  }));
}

// ── Route search ────────────────────────────────────────────────────────────

function* combinations<T>(items: T[], k: number, start = 0, picked: T[] = []): Generator<T[]> {
  if (picked.length === k) {
    yield picked.slice();
    return;
  }
  for (let i = start; i <= items.length - (k - picked.length); i++) {
    picked.push(items[i]);
    yield* combinations(items, k, i + 1, picked);
    picked.pop();
  }
}

function* permutations<T>(items: T[]): Generator<T[]> {
  if (items.length <= 1) {
    yield items.slice();
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) yield [items[i], ...p];
  }
}

/**
 * What travel costs in score points (a good place scores 60–80). An hour on the
 * road costs about a third of a good place, more on relaxed trips, and every
 * move costs a fixed amount for packing, checking out and checking in.
 */
function travelWeight(prefs: Preferences): number {
  return 14 + (10 - (prefs.pace ?? 5)) * 1.2;
}
const MOVE_COST = 25;

/** Planner knobs, exported so tests and tuning runs can see them. */
export const PLANNER_TUNING = {
  /** Value of an unplanned day in a city you just reached (halves, thirds…). */
  freeDay: 30,
  /** Penalty per day a base falls short of the pace's usual stay. */
  shortStay: 30,
  /** Penalty per day a base runs past its usual stay (doubled past twice the usual stay). */
  longStay: 12,
  /** Penalty for sleeping in a place people usually visit as a day trip. */
  dayTripBase: 60,
  /**
   * Places seen on days past a city's usual stay count at this factor, compounding
   * per extra day (0.6, 0.36…). With 12–20 places in big cities, full value let
   * Istanbul take a whole 10-day trip.
   */
  overstayPlaceFactor: 0.6,
};

/**
 * Usual days in a base: the city's typical stay from @via/core/stays, one
 * more on relaxed trips (pace ≤ 3) and one fewer on packed ones (pace ≥ 7),
 * never below its minimum. Cities without data use 4 / 3 / 2 by pace.
 */
export function usualStay(city: { city: string; countryCode: string }, pace: number): number {
  const data = cityStay(city.countryCode, city.city);
  if (!data) return pace <= 3 ? 4 : pace <= 6 ? 3 : 2;
  const shift = pace <= 3 ? 1 : pace >= 7 ? -1 : 0;
  return Math.max(data.min, data.typical + shift, 1);
}

/**
 * Each base's places: its own, then up to two day-trip places from nearby
 * cities that aren't bases, slightly discounted.
 */
function poolsFor(bases: PlannedCity[], cities: PlannedCity[]): ScoredPlace[][] {
  const baseKeys = new Set(bases.map((b) => b.key));
  return bases.map((b) => {
    const nearby = cities
      .filter((c) => !baseKeys.has(c.key) && distanceKm(b, c) <= DAY_TRIP_KM)
      .flatMap((c) => c.places)
      .map((p) => ({ ...p, score: p.score * 0.85 }))
      .sort((x, y) => y.score - x.score)
      .slice(0, 2);
    return [...b.places, ...nearby].sort((x, y) => y.score - x.score);
  });
}

/**
 * What one more day in a base would add: the scores of the places that day
 * could hold. A stop's first day (arrival or travel) holds fewer places than
 * a full day, so places are counted by slot capacity, not three per day.
 */
function marginalValue(pool: ScoredPlace[], daysSoFar: number, firstDayCap: number, perDay: number, usual: number): number {
  const from = daysSoFar === 0 ? 0 : firstDayCap + (daysSoFar - 1) * perDay;
  const size = daysSoFar === 0 ? firstDayCap : perDay;
  const extraDays = Math.max(0, daysSoFar - usual + 1);
  const placesValue =
    pool.slice(from, from + size).reduce((s, p) => s + p.score, 0) *
    PLANNER_TUNING.overstayPlaceFactor ** extraDays;
  // Free time is worth something too: in full up to the city's usual stay
  // (a day exploring Lisbon is a real day even with no curated place left),
  // then less each extra day. Counted only for the part of the day that has
  // no planned place.
  const freeShare = size > 0 ? 1 - Math.min(size, Math.max(0, pool.length - from)) / size : 1;
  const decay = daysSoFar < usual ? 1 : 1 / (daysSoFar - usual + 2);
  return placesValue + PLANNER_TUNING.freeDay * freeShare * decay;
}

/** Shares the days among stops, one at a time, to whichever gains most. */
function allocateDays(
  pools: ScoredPlace[][],
  totalDays: number,
  fixed: (number | null)[],
  firstDayCaps: number[],
  perDay: number,
  usuals: number[],
): { days: number[]; utility: number } {
  const days = pools.map((_, i) => fixed[i] ?? 1);
  let utility = 0;
  pools.forEach((pool, i) => {
    for (let k = 0; k < days[i]; k++) utility += marginalValue(pool, k, firstDayCaps[i], perDay, usuals[i]);
  });
  let remaining = totalDays - days.reduce((a, b) => a + b, 0);
  while (remaining > 0) {
    let bestIdx = -1;
    let bestGain = -Infinity;
    pools.forEach((pool, i) => {
      if (fixed[i] !== null) return;
      const gain = marginalValue(pool, days[i], firstDayCaps[i], perDay, usuals[i]);
      if (gain > bestGain) {
        bestGain = gain;
        bestIdx = i;
      }
    });
    if (bestIdx === -1) break;
    days[bestIdx] += 1;
    utility += bestGain;
    remaining -= 1;
  }
  return { days, utility };
}

export interface RoutePlan {
  bases: PlannedCity[];
  /** Bases plus, on a return trip, the start city again at the end. */
  stopCities: PlannedCity[];
  pools: ScoredPlace[][];
  days: number[];
  travelHours: number;
  score: number;
}

/**
 * Simulates a route: splits the days, adds up what those days can hold, and
 * subtracts the travel. Null if the route has more stops than days.
 */
export function evaluateRoute(
  bases: PlannedCity[],
  returnTo: PlannedCity | null,
  cities: PlannedCity[],
  totalDays: number,
  trip: TripInput,
  prefs: Preferences,
): RoutePlan | null {
  const withReturn = !!returnTo && bases.length > 1;
  const stopCities = withReturn ? [...bases, returnTo] : bases;
  // Back the day before when the flight is in the morning or the trip back
  // is long, so nobody travels across the country and flies out the same day.
  const backLeg = withReturn ? estimateLeg(bases[bases.length - 1], returnTo, prefs) : null;
  const returnDays = backLeg && (trip.departureTime === "Morning" || backLeg.hours > 3) ? 2 : 1;
  if (stopCities.length + (withReturn ? returnDays - 1 : 0) > totalDays) return null;
  const basePools = poolsFor(bases, cities);
  // The return stop is the departure day back where the trip began: its
  // places were already counted for the first stop, so it counts none here
  // (when the day is built it can still use what's left).
  const pools = withReturn ? [...basePools, basePools[0]] : basePools;
  const valuePools = withReturn ? [...basePools, []] : basePools;

  let travelHours = 0;
  const caps = stopCities.map((c, i) => {
    if (i === 0) return arrivalSlots(trip).length;
    const leg = estimateLeg(stopCities[i - 1], c, prefs);
    travelHours += leg.hours;
    return travelSlots(leg).length;
  });
  const fixed = stopCities.map((_, i) => (withReturn && i === stopCities.length - 1 ? returnDays : null));
  const perDay = (prefs.pace ?? 5) <= 3 ? 2 : 3;
  const pace = prefs.pace ?? 5;
  const usual = stopCities.map((c) => usualStay(c, pace));
  const { days, utility } = allocateDays(valuePools, totalDays, fixed, caps, perDay, usual);
  const moves = stopCities.length - 1;
  // Short stays: every base (not the fixed return stop) below its usual stay.
  const shortfall = days.reduce((sum, d, i) => sum + (fixed[i] === null ? Math.max(0, usual[i] - d) : 0), 0);
  const overstay = days.reduce(
    (sum, d, i) => sum + (fixed[i] === null ? Math.max(0, d - usual[i]) + Math.max(0, d - usual[i] * 2) : 0),
    0,
  );
  // Day-trip places as a base (Versailles, Nara…), unless it's where the trip starts.
  const dayTripBases = bases.filter((b, i) => i > 0 && cityStay(b.countryCode, b.city)?.dayTrip).length;
  const score =
    utility -
    travelHours * travelWeight(prefs) -
    moves * MOVE_COST -
    shortfall * PLANNER_TUNING.shortStay -
    overstay * PLANNER_TUNING.longStay -
    dayTripBases * PLANNER_TUNING.dayTripBase;
  return { bases, stopCities, pools, days, travelHours, score };
}

/** Limits on the route search, used to build alternative plans. */
export interface RouteLimits {
  /** Fewest and most bases (a return to the start doesn't count as one). */
  minBases?: number;
  maxBases?: number;
  /** Route signatures to skip, so a plan differs from ones already shown. */
  exclude?: ReadonlySet<string>;
}

/**
 * Cities and days per stop, in alphabetical order and skipping stops with no
 * days. Order is left out on purpose: the same cities and days visited in
 * reverse is a near-copy, not a different plan.
 */
export function routeSignature(stops: { city: string }[], days: number[]): string {
  return stops
    .map((c, i) => (days[i] > 0 ? `${c.city}:${days[i]}` : ""))
    .filter(Boolean)
    .sort()
    .join("|");
}

/**
 * Best route over every number of bases (1–6), every subset of the top cities
 * and every order, with the start first and a fixed end last. Candidates are
 * capped at eight so this stays well under a second. Null when the limits
 * leave no route.
 */
export function chooseRoute(
  cities: PlannedCity[],
  totalDays: number,
  start: PlannedCity,
  end: PlannedCity | null,
  returnTo: PlannedCity | null,
  trip: TripInput,
  prefs: Preferences,
  limits: RouteLimits = {},
): RoutePlan | null {
  const forced = end && end !== start ? [start, end] : [start];
  const pool = cities.filter((c) => !forced.includes(c)).slice(0, 8);
  const maxCount = Math.min(
    limits.maxBases ?? Infinity,
    totalDays <= 2 ? forced.length : Math.max(forced.length, Math.min(6, forced.length + pool.length, totalDays - (returnTo ? 1 : 0))),
  );
  const minCount = Math.max(forced.length, limits.minBases ?? 0);

  let best: RoutePlan | null = null;
  for (let count = minCount; count <= maxCount; count++) {
    for (const extra of combinations(pool, count - forced.length)) {
      for (const order of permutations(extra)) {
        const bases = [start, ...order, ...(forced.length > 1 ? [end!] : [])];
        const route = evaluateRoute(bases, returnTo, cities, totalDays, trip, prefs);
        if (!route || (best && route.score <= best.score)) continue;
        if (limits.exclude?.has(routeSignature(route.stopCities, route.days))) continue;
        best = route;
      }
    }
  }
  return best;
}

// ── Day building ────────────────────────────────────────────────────────────

function arrivalSlots(trip: TripInput): SlotName[] {
  switch (trip.arrivalTime) {
    case "Morning":
      return ["afternoon", "evening"];
    case "Afternoon":
      return ["evening"];
    default:
      return [];
  }
}

function departureSlots(trip: TripInput): SlotName[] {
  switch (trip.departureTime) {
    case "Morning":
      return [];
    case "Afternoon":
      return ["morning"];
    case "Evening":
      return ["morning", "afternoon"];
    default:
      return ["morning", "afternoon", "evening"];
  }
}

function travelSlots(leg: PlannedLeg): SlotName[] {
  if (leg.hours <= 3) return ["afternoon", "evening"];
  if (leg.hours <= 6) return ["evening"];
  return [];
}

function emptySlots(): Record<SlotName, PlannedSlot> {
  return {
    morning: { place: null, note: null },
    afternoon: { place: null, note: null },
    evening: { place: null, note: null },
  };
}

interface DayContext {
  base: { city: string; lat: number; lng: number };
  pool: ScoredPlace[];
  used: Set<string>;
  open: SlotName[];
  /** Arrival and departure days: nothing long and no day trips. */
  light: boolean;
}

/**
 * Fills a day's open slots, best place first: score plus how well it suits
 * the slot, minus distance from the day's first place so a day stays in one
 * part of town. Long places (5h+) go in the morning and take the afternoon too.
 * Places outside the base city are allowed only as a morning day trip.
 */
function fillDay(ctx: DayContext, slots: Record<SlotName, PlannedSlot>): void {
  let anchor: { lat: number; lng: number } = ctx.base;
  const open = new Set(ctx.open);

  for (const slot of SLOTS) {
    if (!open.has(slot)) continue;
    let best: ScoredPlace | null = null;
    let bestValue = -Infinity;
    for (const p of ctx.pool) {
      if (ctx.used.has(p.id)) continue;
      const away = distanceKm(ctx.base, p) > 25;
      if (away && (slot !== "morning" || ctx.light)) continue;
      if (ctx.light && p.hours > 3) continue;
      if (slot === "evening" && !isEveningPlace(p)) continue;
      if (slot !== "evening" && isNightOnly(p)) continue;
      const long = p.hours >= 5;
      if (long && (slot !== "morning" || !open.has("afternoon"))) continue;
      const value = p.score + slotFit(p, slot) - distanceKm(anchor, p) * (away ? 0.15 : 0.5) - (away ? 8 : 0);
      if (value > bestValue) {
        bestValue = value;
        best = p;
      }
    }
    if (!best) continue;
    ctx.used.add(best.id);
    const away = distanceKm(ctx.base, best) > 25;
    slots[slot] = { place: best, note: null, dayTrip: away };
    if (slot === "morning" && best.hours >= 5) {
      slots.afternoon = { place: best, note: null, continued: true, dayTrip: away };
      open.delete("afternoon");
    }
    if (anchor === ctx.base) anchor = best;
  }
}

function addNotes(day: PlannedDay, open: SlotName[], trip: TripInput, prefs: Preferences): void {
  const s = day.slots;
  if (day.kind === "arrival" || day.kind === "arrival-departure") {
    const land = `Arrive${trip.arrivalAirport ? ` at ${trip.arrivalAirport}` : ""}, transfer and check in`;
    if (trip.arrivalTime === "Morning") s.morning.note ??= land;
    else if (trip.arrivalTime === "Afternoon") {
      s.morning.note ??= "Travel day";
      s.afternoon.note ??= land;
    } else {
      s.morning.note ??= "Travel day";
      s.afternoon.note ??= "Travel day";
      s.evening.note ??= `${land}, then an easy dinner near your stay`;
    }
  }
  const leaving = day.kind === "departure" || day.kind === "arrival-departure";
  if (day.leg) {
    s.morning.note ??= `Travel to ${day.leg.to} by ${day.leg.mode} (about ${Math.max(0.5, Math.round(day.leg.hours * 2) / 2)}h)`;
    if (day.leg.hours > 3 && !leaving) s.afternoon.note ??= `Arrive in ${day.leg.to} and check in`;
  }
  if (leaving) {
    const leave = `Transfer to ${trip.originAirport ? "the airport" : "your departure"} and fly home`;
    const at: SlotName | null =
      trip.departureTime === "Morning" ? "morning" : trip.departureTime === "Afternoon" ? "afternoon" : trip.departureTime === "Evening" ? "evening" : null;
    if (at) {
      // A travel leg already holds the morning; the flight goes in the next free slot.
      const slot = s[at].note && at === "morning" && day.leg ? "afternoon" : at;
      s[slot] = { place: null, note: leave };
      for (const later of SLOTS.slice(SLOTS.indexOf(slot) + 1)) s[later] = { place: null, note: "On your way home" };
    }
  }
  for (const slot of SLOTS) {
    if (s[slot].place || s[slot].note) continue;
    if (slot === "evening") s.evening.note = `Dinner in ${day.city}`;
    else if (!open.includes(slot) && (prefs.pace ?? 5) <= 3) s[slot].note = `Free ${slot} to rest or wander`;
    else s[slot].note = `Explore ${day.city} at your own pace`;
  }
}

/**
 * Group trips with different flights: the slots before the last person lands
 * and after the first person leaves aren't planned for the group, so they get
 * a light suggestion for whoever is there ("Sam is in already: a light morning
 * near your stay; everyone meets for dinner"). Only notes: no places, so the
 * group's plan is the same for everyone.
 */
function addGroupNotes(day: PlannedDay, trip: TripInput, timing: GroupTiming): void {
  const s = day.slots;
  const is = (n: string[]) => (n.length > 1 ? "are" : "is");
  if ((day.kind === "arrival" || day.kind === "arrival-departure") && timing.early.length) {
    const groupAt = partIndex(timing.arrivalTime);
    const meet = groupAt >= 2 ? "for dinner" : `in the ${SLOTS[groupAt]}`;
    SLOTS.forEach((slot, i) => {
      if (i >= groupAt || s[slot].place) return;
      // Someone who lands in the morning is free from the afternoon on.
      const here = timing.early.filter((e) => partIndex(e.arrivalTime) < i).map((e) => e.name);
      if (here.length) s[slot] = { place: null, note: `${nameList(here)} ${is(here)} in already: a light ${slot} near your stay, then everyone meets ${meet}` };
    });
    const landing = SLOTS[groupAt];
    if (landing && !s[landing].place) {
      s[landing] = { place: null, note: `${nameList(timing.lastIn)} land${timing.lastIn.length > 1 ? "" : "s"} last${trip.arrivalAirport ? ` at ${trip.arrivalAirport}` : ""}: check in and meet up` };
    }
  }
  if ((day.kind === "departure" || day.kind === "arrival-departure") && timing.late.length) {
    const leaveAt = partIndex(timing.departureTime);
    SLOTS.forEach((slot, j) => {
      if (j < leaveAt || s[slot].place) return;
      const staying = timing.late.filter((l) => partIndex(l.departureTime) > j).map((l) => l.name);
      const leaving = j === leaveAt ? `${nameList(timing.firstOut)} head${timing.firstOut.length > 1 ? "" : "s"} to the airport. ` : "";
      if (staying.length) s[slot] = { place: null, note: `${leaving}${nameList(staying)}: a free ${slot} in ${day.city} before your flight${staying.length > 1 ? "s" : ""}` };
    });
  }
}

// ── Plan ────────────────────────────────────────────────────────────────────

export function planTrip(input: PlanInput): TripPlan {
  return buildPlan(input)!;
}

/**
 * Settings for an alternative plan: a different pace and limits on the
 * number of bases. Null when the limits leave no route.
 */
export interface PlanVariant extends RouteLimits {
  pace?: number;
}

export function buildPlan(input: PlanInput, variant: PlanVariant = {}): TripPlan | null {
  const { experiences, events } = input;
  // Group trips: plan together after the last arrival and before the first departure.
  const timing = input.trip.travelers?.length ? groupTiming(input.trip.travelers, input.trip) : null;
  const trip = timing ? { ...input.trip, arrivalTime: timing.arrivalTime, departureTime: timing.departureTime } : input.trip;
  const prefs = variant.pace === undefined ? input.prefs : { ...input.prefs, pace: variant.pace };
  const limited = variant.minBases !== undefined || variant.maxBases !== undefined || !!variant.exclude?.size;
  const fallbackCountry = trip.countries[0] ?? "IT";
  const totalDays = Math.max(1, daysBetween(trip.startDate, trip.endDate));
  const notes: string[] = [];

  const scored = applyVotes(scorePlaces(experiences, prefs, trip), input.votes);
  const cities = groupIntoCities(scored, fallbackCountry).sort((a, b) => b.value - a.value);
  if (cities.length === 0) {
    if (limited) return null;
    return { totalDays, stops: [], days: [], travelHours: 0, shortlist: [], notes: ["No places to plan with."], signature: "" };
  }

  const findCity = (name: string): PlannedCity | null =>
    name ? (cities.find((c) => normalize(c.city) === normalize(name)) ?? null) : null;

  let start = findCity(trip.startCity);
  if (trip.startCity && !start) {
    notes.push(`No curated places in ${trip.startCity} yet, so the plan starts in ${cities[0].city}.`);
  }
  start ??= cities[0];
  const end = trip.returnTrip ? null : findCity(trip.endCity);
  const returnTo = trip.returnTrip ? start : null;

  const route =
    chooseRoute(cities, totalDays, start, end, returnTo, trip, prefs, variant) ??
    (limited ? null : evaluateRoute([start], null, cities, totalDays, trip, prefs));
  if (!route) return null;
  const { stopCities, pools: stopPools, days: daysPerStop } = route;
  const withReturn = stopCities.length > route.bases.length;

  const stops: PlannedStop[] = [];
  let firstDay = 1;
  stopCities.forEach((c, i) => {
    if (daysPerStop[i] <= 0) return;
    stops.push({
      city: c.city,
      countryCode: c.countryCode,
      lat: c.lat,
      lng: c.lng,
      days: daysPerStop[i],
      firstDay,
      isReturn: withReturn && i === stopCities.length - 1,
    });
    firstDay += daysPerStop[i];
  });

  const used = new Set<string>();
  const days: PlannedDay[] = [];
  let travelHours = 0;

  stops.forEach((stop, si) => {
    const pool = stopPools[si];
    for (let d = 0; d < stop.days; d++) {
      const dayNumber = stop.firstDay + d;
      const date = addDays(trip.startDate, dayNumber - 1);
      const first = dayNumber === 1;
      const last = dayNumber === totalDays;
      const leg = d === 0 && si > 0 ? estimateLeg(stops[si - 1], stop, prefs) : null;
      if (leg) travelHours += leg.hours;

      let kind: DayKind = "full";
      if (first && last) kind = "arrival-departure";
      else if (first) kind = "arrival";
      else if (last) kind = "departure";
      else if (leg) kind = "travel";

      let open: SlotName[];
      if (kind === "arrival") open = arrivalSlots(trip);
      else if (kind === "arrival-departure") open = arrivalSlots(trip).filter((s) => departureSlots(trip).includes(s));
      else if (kind === "departure") open = leg ? [] : departureSlots(trip);
      else if (kind === "travel") open = travelSlots(leg!);
      else open = (prefs.pace ?? 5) <= 3 ? ["morning", "evening"] : [...SLOTS];

      const day: PlannedDay = {
        dayNumber,
        date,
        city: stop.city,
        countryCode: stop.countryCode,
        kind,
        leg,
        slots: emptySlots(),
        events: events.filter((e) => normalize(e.city) === normalize(stop.city) && dateOverlaps(date, e.start, e.end)),
      };
      const light = kind !== "full" && kind !== "travel";
      fillDay({ base: stop, pool: pool ?? [], used, open, light }, day.slots);
      addNotes(day, open, trip, prefs);
      if (timing) addGroupNotes(day, trip, timing);
      days.push(day);
    }
  });

  return {
    totalDays,
    stops,
    days,
    travelHours: Math.round(travelHours * 10) / 10,
    shortlist: scored,
    notes,
    signature: routeSignature(stops, stops.map((s) => s.days)),
  };
}

// ── Rendering ───────────────────────────────────────────────────────────────

function accommodationFor(prefs: Preferences, area: string): ItineraryDay["accommodation"] {
  const style = prefs.accomStyle ?? 5;
  const local = (prefs.accomType ?? 5) >= 7;
  const type = style <= 3 ? "hostel" : local ? "guesthouse" : style >= 7 ? "boutique hotel" : "hotel";
  const cost = style >= 7 ? 220 : style <= 3 ? 45 : 110;
  return { type, name: `${local ? "Local stay" : "Hotel"} in the ${area}`, area, est_cost_per_night_usd: cost };
}

function dinnerCost(prefs: Preferences): number {
  const style = prefs.accomStyle ?? 5;
  return style >= 7 ? 70 : style <= 3 ? 20 : 40;
}

function placeTips(p: ScoredPlace): string {
  const booking = p.requires_booking
    ? ` Book ahead${p.book_ahead_days ? ` (at least ${p.book_ahead_days} days before)` : ""}.`
    : "";
  return `${p.description}${booking}`.trim();
}

function themeFor(day: PlannedDay): string {
  if (day.kind === "arrival" || day.kind === "arrival-departure") return `Arrival in ${day.city}`;
  if (day.kind === "departure" && !day.slots.morning.place && !day.slots.afternoon.place) return `Departure from ${day.city}`;
  if (day.leg) return `${day.leg.from} → ${day.city}`;
  const trip = SLOTS.map((s) => day.slots[s]).find((s) => s.dayTrip && s.place);
  if (trip?.place) return `Day trip to ${trip.place.city}`;
  const names = SLOTS.map((s) => day.slots[s].place)
    .filter((p, i, all): p is ScoredPlace => !!p && all.indexOf(p) === i)
    .slice(0, 2)
    .map((p) => p.name);
  return names.length ? `${day.city}: ${names.join(" & ")}` : `${day.city} at your own pace`;
}

/** The plan as a full itinerary (used when Claude isn't). */
export function planToItinerary(plan: TripPlan, prefs: Preferences): Itinerary {
  return plan.days.map((day) => {
    const flavor = countryFlavor(day.countryCode);
    const slot = (s: SlotName): ItineraryDay["morning"] => {
      const planned = day.slots[s];
      if (planned.place && planned.continued) {
        return {
          activity: `More time at ${planned.place.name}`,
          location: planned.place.city,
          duration_hours: Math.max(1, Math.round((planned.place.hours - 3.5) * 2) / 2),
          cost_usd: 0,
          tips: "This one takes most of the day.",
        };
      }
      if (planned.place) {
        return {
          activity: planned.place.name,
          location: planned.place.city,
          duration_hours: planned.place.hours,
          cost_usd: planned.place.cost_usd,
          tips: placeTips(planned.place),
        };
      }
      const dinner = planned.note?.startsWith("Dinner") ?? false;
      return {
        activity: planned.note ?? `Free time in ${day.city}`,
        location: day.city,
        duration_hours: dinner ? 2 : 3,
        cost_usd: dinner ? dinnerCost(prefs) : 0,
        tips: "",
      };
    };

    const morning = slot("morning");
    const afternoon = slot("afternoon");
    const evening = slot("evening");
    const lastDay = day.dayNumber === plan.totalDays;
    const accommodation = lastDay
      ? { type: "none", name: "No stay needed", area: flavor.accomArea, est_cost_per_night_usd: 0 }
      : accommodationFor(prefs, flavor.accomArea);
    const transport = day.leg
      ? {
          mode: day.leg.mode,
          duration: `about ${Math.max(0.5, Math.round(day.leg.hours * 2) / 2)}h`,
          cost_usd: legCost(day.leg),
          booking_note: flavor.transportNote,
        }
      : null;
    const event = day.events[0];

    return {
      day_number: day.dayNumber,
      date: day.date,
      country: flavor.name,
      city: day.city,
      day_theme: themeFor(day),
      morning,
      afternoon,
      evening,
      transport_from_previous: transport,
      accommodation,
      daily_total_cost_usd:
        morning.cost_usd + afternoon.cost_usd + evening.cost_usd + accommodation.est_cost_per_night_usd + (transport?.cost_usd ?? 0),
      local_tip: flavor.localTips[(day.dayNumber - 1) % flavor.localTips.length] ?? "",
      event_highlight: event ? { name: event.name, url: event.url || "#", source: event.source } : null,
    };
  });
}

/**
 * The plan in compact form for the prompt: route, then each day's kind,
 * travel and the place (by exact name) or note in each slot.
 */
export function planForPrompt(plan: TripPlan): string {
  const route = plan.stops.map((s) => `${s.city} (${s.days} day${s.days === 1 ? "" : "s"})`).join(" → ");
  const days = plan.days.map((d) => ({
    day: d.dayNumber,
    date: d.date,
    city: d.city,
    kind: d.kind,
    ...(d.leg ? { travel: `${d.leg.from} → ${d.leg.to}, ${d.leg.mode}, ~${d.leg.hours}h` } : {}),
    morning: d.slots.morning.place ? (d.slots.morning.continued ? `(continues) ${d.slots.morning.place.name}` : d.slots.morning.place.name) : `[${d.slots.morning.note}]`,
    afternoon: d.slots.afternoon.place
      ? d.slots.afternoon.continued
        ? `(continues ${d.slots.afternoon.place.name})`
        : d.slots.afternoon.place.name
      : `[${d.slots.afternoon.note}]`,
    evening: d.slots.evening.place ? d.slots.evening.place.name : `[${d.slots.evening.note}]`,
    ...(d.events.length ? { events: d.events.map((e) => e.name) } : {}),
  }));
  return `ROUTE: ${route}\n${plan.notes.length ? `NOTES: ${plan.notes.join(" ")}\n` : ""}DAYS: ${JSON.stringify(days)}`;
}
