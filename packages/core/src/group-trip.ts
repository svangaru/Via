/**
 * Group trip planning (phase 5.6): "when are we all free" before "where".
 * Pure: the server loads rows and passes "now"; nothing here touches a
 * database, the network or the clock.
 *
 * Steps: dates → destination → preferences (sliders and flights) → plan.
 * The organizer (trip owner) has the final say whenever a vote ties or stalls,
 * and can move the group on at any time.
 */

import { addDays, daysBetween } from "./dates";
import type { PartOfDay, Traveler } from "./types";

export type { Traveler };

// ── Steps ───────────────────────────────────────────────────────────────────

export const GROUP_STAGES = ["dates", "destination", "preferences", "plan"] as const;
export type GroupStage = (typeof GROUP_STAGES)[number];

export const STAGE_LABEL: Record<GroupStage, string> = {
  dates: "Dates",
  destination: "Destination",
  preferences: "Preferences and flights",
  plan: "Plan",
};

export function isGroupStage(value: unknown): value is GroupStage {
  return typeof value === "string" && (GROUP_STAGES as readonly string[]).includes(value);
}

export function stageIndex(stage: GroupStage): number {
  return GROUP_STAGES.indexOf(stage);
}

export function nextStage(stage: GroupStage): GroupStage | null {
  return GROUP_STAGES[stageIndex(stage) + 1] ?? null;
}

/** Longest trip a group can ask for, and the widest window to search. */
export const MAX_GROUP_TRIP_DAYS = 30;
export const MAX_WINDOW_DAYS = 366;

/** What the organizer sets up front. Dates are ISO YYYY-MM-DD, inclusive. */
export interface GroupSetup {
  windowStart: string;
  windowEnd: string;
  minDays: number;
  maxDays: number;
}

/** Null when the setup is usable, else what to fix, in plain words. */
export function setupProblem(s: GroupSetup, today: string): string | null {
  if (s.windowStart < today) return "The date window has to start today or later";
  if (s.windowEnd < s.windowStart) return "The window has to end after it starts";
  if (daysBetween(s.windowStart, s.windowEnd) > MAX_WINDOW_DAYS) return "Keep the window within a year";
  if (s.minDays < 2 || s.maxDays > MAX_GROUP_TRIP_DAYS || s.minDays > s.maxDays) {
    return `Trip length has to be between 2 and ${MAX_GROUP_TRIP_DAYS} days, shortest first`;
  }
  if (daysBetween(s.windowStart, s.windowEnd) < s.minDays) return "The window is shorter than the shortest trip";
  return null;
}

// ── Invite links ────────────────────────────────────────────────────────────

export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
/** Group trips still gathering dates: links last a week (decided Dec 17, 2026). */
export const PLANNING_INVITE_TTL_MS = 7 * INVITE_TTL_MS;

/**
 * When an invite link stops working. Ordinary trips: 24 hours. Group trips
 * whose dates aren't picked yet: 7 days. Once dates are picked a group link
 * lasts until then or 24 hours from when it was made, whichever is later, so
 * a link is never shorter-lived than an ordinary one.
 */
export function inviteExpiry(createdAt: Date, trip: { isGroup: boolean; datesPickedAt: Date | null }): Date {
  const created = createdAt.getTime();
  if (!trip.isGroup) return new Date(created + INVITE_TTL_MS);
  const week = created + PLANNING_INVITE_TTL_MS;
  if (!trip.datesPickedAt) return new Date(week);
  return new Date(Math.min(week, Math.max(trip.datesPickedAt.getTime(), created + INVITE_TTL_MS)));
}

// ── Availability ────────────────────────────────────────────────────────────

export interface DateRange {
  start: string;
  end: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Clips ranges to the window, drops broken ones, sorts and merges ranges that
 * touch or overlap. What a person saves is stored this way.
 */
export function normalizeRanges(ranges: DateRange[], window: DateRange): DateRange[] {
  const clipped = ranges
    .filter((r) => ISO_DATE.test(r.start) && ISO_DATE.test(r.end) && r.start <= r.end)
    .map((r) => ({ start: r.start < window.start ? window.start : r.start, end: r.end > window.end ? window.end : r.end }))
    .filter((r) => r.start <= r.end)
    .sort((a, b) => a.start.localeCompare(b.start));
  const out: DateRange[] = [];
  for (const r of clipped) {
    const last = out[out.length - 1];
    if (last && addDays(last.end, 1) >= r.start) {
      if (r.end > last.end) last.end = r.end;
    } else out.push({ ...r });
  }
  return out;
}

/** Every date of a range, inclusive. */
export function datesIn(r: DateRange): string[] {
  const out: string[] = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Ranges from a set of picked days (the calendar's clicks). */
export function rangesFromDays(days: Iterable<string>): DateRange[] {
  const sorted = [...new Set(days)].filter((d) => ISO_DATE.test(d)).sort();
  const out: DateRange[] = [];
  for (const d of sorted) {
    const last = out[out.length - 1];
    if (last && addDays(last.end, 1) === d) last.end = d;
    else out.push({ start: d, end: d });
  }
  return out;
}

export interface PersonAvailability {
  userId: string;
  name: string;
  ranges: DateRange[];
}

export interface HeatDay {
  date: string;
  /** People free that day. */
  free: string[];
}

/** How many people are free on each day of the window. */
export function heatmap(window: DateRange, people: PersonAvailability[]): HeatDay[] {
  const days = datesIn(window);
  return days.map((date) => ({
    date,
    free: people.filter((p) => p.ranges.some((r) => r.start <= date && date <= r.end)).map((p) => p.userId),
  }));
}

export interface DateOption extends DateRange {
  days: number;
  /** People who answered and can make every day. */
  canMake: string[];
  /** People who answered and can't make all of it. */
  cantMake: string[];
}

/**
 * The best date ranges inside the window, for trips of minDays–maxDays.
 * Ranked by how many people can make every day, then longer first, then
 * earlier. Options never overlap each other, so the three are real choices
 * rather than the same week shifted by a day. Only people who answered
 * count; nobody free at all means no options.
 */
export function bestDateOptions(params: GroupSetup & { people: PersonAvailability[]; top?: number }): DateOption[] {
  const { windowStart, windowEnd, minDays, maxDays, people, top = 3 } = params;
  const answered = people.filter((p) => p.ranges.length > 0);
  if (answered.length === 0) return [];
  const window = { start: windowStart, end: windowEnd };
  const heat = heatmap(window, answered);
  const freeSets = heat.map((h) => new Set(h.free));

  const candidates: DateOption[] = [];
  for (let i = 0; i < heat.length; i++) {
    for (let len = minDays; len <= maxDays && i + len <= heat.length; len++) {
      const canMake = answered
        .filter((p) => {
          for (let k = i; k < i + len; k++) if (!freeSets[k].has(p.userId)) return false;
          return true;
        })
        .map((p) => p.userId);
      if (canMake.length === 0) continue;
      candidates.push({
        start: heat[i].date,
        end: heat[i + len - 1].date,
        days: len,
        canMake,
        cantMake: answered.map((p) => p.userId).filter((id) => !canMake.includes(id)),
      });
    }
  }
  candidates.sort((a, b) => b.canMake.length - a.canMake.length || b.days - a.days || a.start.localeCompare(b.start));
  const picked: DateOption[] = [];
  for (const c of candidates) {
    if (picked.some((p) => c.start <= p.end && p.start <= c.end)) continue;
    picked.push(c);
    if (picked.length === top) break;
  }
  return picked;
}

// ── Votes ───────────────────────────────────────────────────────────────────

export interface VoteState {
  /** Votes per choice, most first. */
  counts: { choice: string; votes: number }[];
  /** The single most-voted choice, or null with no votes or a tie at the top. */
  leader: string | null;
  tie: boolean;
  closed: boolean;
}

/**
 * Where a vote stands. A vote with no closing time stays open until the
 * organizer decides. When it closes or ties, the organizer decides.
 */
export function voteState(votes: { choice: string }[], closesAt: Date | null, now: Date): VoteState {
  const tally = new Map<string, number>();
  for (const v of votes) tally.set(v.choice, (tally.get(v.choice) ?? 0) + 1);
  return ranked(tally, !!closesAt && closesAt.getTime() <= now.getTime());
}

function ranked(tally: Map<string, number>, closed: boolean): VoteState {
  const counts = [...tally]
    .filter(([, n]) => n > 0)
    .map(([choice, n]) => ({ choice, votes: n }))
    .sort((a, b) => b.votes - a.votes || a.choice.localeCompare(b.choice));
  const tie = counts.length > 1 && counts[0].votes === counts[1].votes;
  return { counts, leader: counts.length && !tie ? counts[0].choice : null, tie, closed };
}

/**
 * The tally after one person adds (+1) or takes back (-1) a vote for
 * `choice`, so the page can show it before the server answers. People may
 * vote for several choices; the one with the most votes leads.
 */
export function adjustVotes(state: VoteState, choice: string, delta: 1 | -1): VoteState {
  const tally = new Map(state.counts.map((c) => [c.choice, c.votes]));
  tally.set(choice, Math.max(0, (tally.get(choice) ?? 0) + delta));
  return ranked(tally, state.closed);
}

// ── Destination fit ─────────────────────────────────────────────────────────

export interface CountryFitInput {
  code: string;
  /** Share (0–1) of the country's places in season during the trip's months. */
  inSeason: number;
  /** Festivals and events during the dates. */
  events: string[];
  /** Typical weather in the country's main city during the dates, when known. */
  weather?: { highC: number; rain: number } | null;
}

export interface CountryFit {
  code: string;
  /** 0–100. */
  score: number;
  /** "suits" lights the country up on the globe; "fair" shows it dimmer. */
  level: "suits" | "fair" | "poor";
  reasons: string[];
}

/**
 * How well a country suits the picked dates: places in season (up to 60),
 * festivals (8 each, up to 16), and typical weather (up to 24: a comfortable
 * 18–30 °C high, little rain). Weather that couldn't be looked up is scored
 * as neutral so a slow Open-Meteo never hides a country.
 */
export function countryFit(c: CountryFitInput): CountryFit {
  const season = Math.round(Math.max(0, Math.min(1, c.inSeason)) * 60);
  const festivals = Math.min(16, c.events.length * 8);
  let weather = 12;
  const reasons: string[] = [];
  if (c.inSeason >= 0.6) reasons.push("Most places are in season");
  else if (c.inSeason < 0.35) reasons.push("Off season for many places");
  if (c.events.length) reasons.push(c.events.slice(0, 2).join(", ") + (c.events.length > 2 ? ` and ${c.events.length - 2} more` : ""));
  if (c.weather) {
    const { highC, rain } = c.weather;
    const heat = highC >= 18 && highC <= 30 ? 14 : highC >= 12 && highC <= 34 ? 7 : 0;
    const dry = rain <= 0.25 ? 10 : rain <= 0.45 ? 5 : 0;
    weather = heat + dry;
    const temp = `Typically ${Math.round(highC)}°C`;
    reasons.push(rain > 0.45 ? `${temp}, often rainy` : highC > 34 ? `${temp}, very hot` : highC < 12 ? `${temp}, cold` : `${temp}, mostly dry`);
  }
  const score = Math.min(100, season + festivals + weather);
  return { code: c.code, score, level: score >= 60 ? "suits" : score >= 40 ? "fair" : "poor", reasons };
}

/** Months (1–12) the trip touches. */
export function tripMonths(r: DateRange): number[] {
  const months = new Set<number>();
  for (const d of datesIn(r)) months.add(Number(d.slice(5, 7)));
  return [...months];
}

/** Share of places in season for the months: no season data counts as in season. */
export function inSeasonShare(places: { best_months?: number[] }[], months: number[]): number {
  if (places.length === 0) return 0;
  const ok = places.filter((p) => !p.best_months?.length || p.best_months.some((m) => months.includes(m))).length;
  return ok / places.length;
}

// ── Individual flights ──────────────────────────────────────────────────────

const PART_ORDER: PartOfDay[] = ["Morning", "Afternoon", "Evening", "Late night"];
const partRank = (p: PartOfDay) => PART_ORDER.indexOf(p);

export interface GroupTiming {
  /** When the last person lands: group plans start after this. */
  arrivalTime: PartOfDay;
  /** When the first person flies out: group plans end before this. */
  departureTime: PartOfDay;
  /** People who land before the last arrival, and when. */
  early: { name: string; arrivalTime: PartOfDay }[];
  /** People who fly out after the first departure, and when. */
  late: { name: string; departureTime: PartOfDay }[];
  /** Who lands last and who leaves first, for the notes. */
  lastIn: string[];
  firstOut: string[];
}

/** Morning 0, Afternoon 1, Evening 2, Late night 3. */
export function partIndex(p: PartOfDay): number {
  return PART_ORDER.indexOf(p);
}

/**
 * The group's day-1 and last-day timing from everyone's flights. People with
 * no times given follow the trip's own times.
 */
export function groupTiming(travelers: Traveler[], base: { arrivalTime: PartOfDay; departureTime: PartOfDay }): GroupTiming {
  const arrivals = travelers.map((t) => ({ name: t.name, at: t.arrivalTime ?? base.arrivalTime }));
  const departures = travelers.map((t) => ({ name: t.name, at: t.departureTime ?? base.departureTime }));
  if (travelers.length === 0) {
    return { ...base, early: [], late: [], lastIn: [], firstOut: [] };
  }
  const last = arrivals.reduce((a, b) => (partRank(b.at) > partRank(a.at) ? b : a));
  const first = departures.reduce((a, b) => (partRank(b.at) < partRank(a.at) ? b : a));
  return {
    arrivalTime: last.at,
    departureTime: first.at,
    early: arrivals.filter((a) => partRank(a.at) < partRank(last.at)).map((a) => ({ name: a.name, arrivalTime: a.at })),
    late: departures.filter((d) => partRank(d.at) > partRank(first.at)).map((d) => ({ name: d.name, departureTime: d.at })),
    lastIn: arrivals.filter((a) => a.at === last.at).map((a) => a.name),
    firstOut: departures.filter((d) => d.at === first.at).map((d) => d.name),
  };
}

/** "Sam", "Sam and Priya", "Sam, Priya and Lee" */
export function nameList(names: string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * People landing somewhere other than the group's arrival city. Airports
 * serving the same city are fine. `cityOf` maps an airport code to its city
 * (null when the airport isn't one Via knows for the country).
 */
export function arrivingElsewhere(
  travelers: Traveler[],
  groupAirport: string | null,
  cityOf: (code: string) => string | null,
): { name: string; airport: string; city: string | null }[] {
  if (!groupAirport) return [];
  const groupCity = cityOf(groupAirport);
  return travelers
    .filter((t) => t.arrivalAirport && t.arrivalAirport !== groupAirport)
    .map((t) => ({ name: t.name, airport: t.arrivalAirport!, city: cityOf(t.arrivalAirport!) }))
    .filter((t) => !groupCity || t.city !== groupCity);
}

// ── Find flights ────────────────────────────────────────────────────────────

const IATA = /^[A-Z]{3}$/;

/**
 * A Google Flights search in a new tab. Google Flights reads a plain-English
 * query in `q` ("Flights to FCO from JFK on 2027-06-01 through 2027-06-08"),
 * which fills in the from, to and both dates. With the home airport missing it
 * fills in only the destination (the trip's arrival airport, or its start
 * city). No API, no prices, nothing logged.
 */
export function googleFlightsUrl(p: {
  from?: string | null;
  to?: string | null;
  toCity?: string | null;
  depart: string;
  return: string;
}): string {
  const from = p.from?.toUpperCase().trim() ?? "";
  const to = p.to?.toUpperCase().trim() ?? "";
  const dest = IATA.test(to) ? to : p.toCity?.trim() || "";
  const q = IATA.test(from) && dest
    ? `Flights to ${dest} from ${from} on ${p.depart} through ${p.return}`
    : dest
      ? `Flights to ${dest}`
      : "Flights";
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
}

// ── Per-person cost ─────────────────────────────────────────────────────────

/**
 * Rough round-trip economy fare from straight-line distance, in USD: the
 * planner's own flight rate ($60 + $0.08 per km each way), rounded to $10.
 * An estimate to budget with, not a price.
 */
export function flightEstimateUsd(km: number): number {
  return Math.round((2 * (60 + 0.08 * km)) / 10) * 10;
}

/** Great-circle distance in km. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface PersonCost {
  /** The plan's own costs per person (activities, stays, travel), whole dollars. */
  tripUsd: number;
  /** Their round-trip flight estimate, or null without a known home airport. */
  flightUsd: number | null;
  totalUsd: number;
}

/** One person's share: the itinerary is already priced per person. */
export function personCost(days: { daily_total_cost_usd: number }[], flightUsd: number | null): PersonCost {
  const tripUsd = Math.round(days.reduce((s, d) => s + (d.daily_total_cost_usd || 0), 0));
  return { tripUsd, flightUsd, totalUsd: tripUsd + (flightUsd ?? 0) };
}

// ── Messages to paste into the group's own chat ─────────────────────────────

/** "Friday" within a week, else "Fri, Jun 20". Uses the date only (no time zone math). */
export function deadlineLabel(deadline: string, today: string): string {
  const d = new Date(`${deadline}T12:00:00Z`);
  const ahead = daysBetween(today, deadline) - 1;
  if (ahead >= 0 && ahead < 7) return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

export function shareMessage(p: {
  stage: GroupStage;
  tripName: string;
  link: string;
  deadline?: string | null;
  today: string;
  countryName?: string | null;
}): string {
  const by = p.deadline ? ` by ${deadlineLabel(p.deadline, p.today)}` : "";
  switch (p.stage) {
    case "dates":
      return `Add your dates for ${p.tripName}${by}: ${p.link}`;
    case "destination":
      return `Vote on where we go for ${p.tripName}${by}: ${p.link}`;
    case "preferences":
      return `Set your preferences and flights for ${p.tripName}${p.countryName ? ` (${p.countryName})` : ""}${by}: ${p.link}`;
    case "plan":
      return `Pick your favourite route for ${p.tripName}${by}: ${p.link}`;
  }
}
