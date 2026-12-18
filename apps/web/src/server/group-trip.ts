import { z } from "zod";
import { prisma } from "@via/db/client";
import type { SwapSuggestion } from "@via/core/weather-swap";
import type { BookByReminder } from "@via/core/itinerary/booking";
import { loadTripAlerts } from "./trip-alerts";
import {
  BUDGET_LEVEL_KEYS,
  affordableLevel,
  budgetLevelInfo,
  isBudgetLevel,
  levelTripUsd,
  tripBudgetLevel,
  type BudgetLevel,
} from "@via/core/budget-level";
import { loadActiveItinerary } from "@via/db/persist";
import { addDays, daysBetween, todayIso, toIsoDate } from "@via/core/dates";
import { GLOBE_COUNTRIES, countryFlavor, defaultCity } from "@via/core/constants";
import { ARRIVAL_AIRPORTS, findAirport } from "@via/core/airports";
import type { TripRole } from "@via/core/roles";
import {
  arrivingElsewhere,
  bestDateOptions,
  countryFit,
  flightEstimateUsd,
  googleFlightsUrl,
  groupTiming,
  haversineKm,
  heatmap,
  inSeasonShare,
  isGroupStage,
  nextStage,
  normalizeRanges,
  personCost,
  setupProblem,
  stageIndex,
  tripMonths,
  voteState,
  type CountryFit,
  type DateOption,
  type DateRange,
  type GroupStage,
  type PersonCost,
  type VoteState,
} from "@via/core/group-trip";
import { homeAirportPoint } from "@via/core/home-airports";
import type { PartOfDay } from "@via/core/types";
import { asTripPlan, planCard, type PlanCard } from "@via/ml/options";
import { cachedGroundingContext } from "@via/integrations/cache";
import { averageWeather, cityPoints } from "@via/integrations/weather";
import { HttpError } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { groupPlanning, loadTravelers } from "@/server/group";

/**
 * Group trip planning (phase 5.6). Pure rules live in @via/core/group-trip;
 * this module loads and saves rows. Prisma bypasses RLS, so every function
 * checks the caller's role through loadTripAs first:
 *
 *  - any member marks their own free days, votes, adds their own flights
 *  - only the organizer (owner) sets deadlines and closing times, picks the
 *    dates, decides votes and moves the group to the next step
 */

const displayName = (u: { name: string | null; email: string }) => u.name?.trim() || u.email.split("@")[0];
const LIVE = GLOBE_COUNTRIES.filter((c) => c.active).map((c) => c.code as string);
const iata = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === "" || /^[A-Z]{3}$/.test(v), "Use a 3-letter airport code");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const part = z.enum(["Morning", "Afternoon", "Evening", "Late night"]);

// ── Creating ────────────────────────────────────────────────────────────────

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Give the trip a name").max(80, "Keep the name under 80 characters"),
  windowStart: isoDate,
  windowEnd: isoDate,
  minDays: z.number().int(),
  maxDays: z.number().int(),
  shortlist: z.array(z.string().length(2).toUpperCase()).max(10).default([]),
});

/**
 * A new group trip. It starts in "planning" with no dates or country chosen:
 * the dates are placeholders (window start plus the shortest length) until
 * the organizer picks real ones.
 */
export async function createGroupTrip(userId: string, body: z.infer<typeof createGroupSchema>): Promise<string> {
  // A day of slack so an organizer west of UTC can start the window on their today.
  const problem = setupProblem(body, addDays(todayIso(), -1));
  if (problem) throw new HttpError(400, problem);
  const shortlist = [...new Set(body.shortlist)].filter((c) => LIVE.includes(c));
  const country = shortlist[0] ?? "IT";
  const city = shortlist.length === 1 ? defaultCity(country) : "";
  const trip = await prisma.trip.create({
    data: {
      createdBy: userId,
      tripName: body.name,
      status: "planning",
      groupStage: "dates",
      isCollaborative: true,
      windowStart: new Date(body.windowStart),
      windowEnd: new Date(body.windowEnd),
      minDays: body.minDays,
      maxDays: body.maxDays,
      shortlist,
      startDate: new Date(body.windowStart),
      endDate: new Date(addDays(body.windowStart, body.minDays - 1)),
      startCity: city,
      endCity: city,
      startCountry: country,
      endCountry: country,
      countries: shortlist.length === 1 ? shortlist : [],
      preferences: { create: {} },
      activity: { create: { userId, kind: "created" } },
    },
    select: { id: true },
  });
  return trip.id;
}

// ── Loading ─────────────────────────────────────────────────────────────────

type GroupTrip = Awaited<ReturnType<typeof loadTripAs>> & {
  groupStage: GroupStage;
  windowStart: Date;
  windowEnd: Date;
  minDays: number;
  maxDays: number;
};

/** The trip, for someone with at least `needed` on it; 404 if it isn't a group trip. */
export async function loadGroupTrip(userId: string, tripId: string, needed: TripRole = "viewer"): Promise<GroupTrip> {
  const trip = await loadTripAs(userId, tripId, needed);
  if (!isGroupStage(trip.groupStage) || !trip.windowStart || !trip.windowEnd || !trip.minDays || !trip.maxDays) {
    throw new HttpError(404, "Not a group trip");
  }
  return trip as GroupTrip;
}

export interface GroupMember {
  userId: string;
  name: string;
  image: string | null;
  role: TripRole;
  isMe: boolean;
  answered: boolean;
}

export interface FeedItem {
  id: string;
  name: string;
  kind: string;
  detail: string | null;
  createdAt: string;
}

export interface MemberFlights {
  userId: string;
  name: string;
  homeAirport: string | null;
  arrivalAirport: string | null;
  arrivalTime: PartOfDay | null;
  arrivalFlight: string | null;
  departureTime: PartOfDay | null;
  departureFlight: string | null;
}

export interface GroupView {
  tripId: string;
  name: string;
  stage: GroupStage;
  isOrganizer: boolean;
  myRole: TripRole;
  window: DateRange;
  minDays: number;
  maxDays: number;
  shortlist: string[];
  /** Picked dates, or null while still gathering. */
  dates: DateRange | null;
  deadline: string | null;
  members: GroupMember[];
  myRanges: DateRange[];
  heat: { date: string; free: number; names: string[] }[];
  dateOptions: (DateOption & { cantMakeNames: string[] })[];
  missing: string[];
  destination: {
    candidates: string[];
    fits: CountryFit[];
    votes: VoteState;
    /** Everything I voted for: people may vote for several. */
    myVotes: string[];
    closesAt: string | null;
    chosen: string | null;
  };
  flights: {
    mine: MemberFlights | null;
    myHomeAirport: string | null;
    people: MemberFlights[];
    elsewhere: { name: string; airport: string; city: string | null }[];
    timing: { arrivalTime: PartOfDay; departureTime: PartOfDay; lastIn: string[]; firstOut: string[]; early: string[]; late: string[] } | null;
    groupAirport: string | null;
    findFlightsUrl: string | null;
  };
  routes: {
    options: { id: string; card: PlanCard }[];
    votes: VoteState;
    /** Everything I voted for: people may vote for several. */
    myVotes: string[];
    closesAt: string | null;
  } | null;
  hasItinerary: boolean;
  /** Budget levels: mine, what the group can afford, the organizer's pick and a per-person estimate. */
  budget: {
    mine: BudgetLevel | null;
    affordable: BudgetLevel | null;
    /** The organizer's pick (null = the affordable level). */
    chosen: BudgetLevel | null;
    /** What the planner uses. */
    level: BudgetLevel | null;
    answered: number;
    people: number;
    /** Per person at the trip's level, once the dates are picked (no flights). */
    perPersonUsd: number | null;
    days: number | null;
  };
  /** Weather swaps waiting for an answer and places to book soon (once there's a plan). */
  alerts: { swaps: (SwapSuggestion & { dayNumber: number })[]; bookBy: BookByReminder[] } | null;
  myCost: PersonCost | null;
  feed: FeedItem[];
  /** Comments on the group page itself (day_comments, day 0). */
  comments: { id: string; name: string; body: string; createdAt: string; mine: boolean }[];
  /** Live destination for the step links. */
  countryName: string | null;
  today: string;
}

/** Everything the group page shows, for one member. */
export async function loadGroupView(userId: string, tripId: string): Promise<GroupView> {
  const trip = await loadGroupTrip(userId, tripId);
  const stage = trip.groupStage;
  const window = { start: toIsoDate(trip.windowStart), end: toIsoDate(trip.windowEnd) };
  const picked = trip.datesPickedAt ? { start: toIsoDate(trip.startDate), end: toIsoDate(trip.endDate) } : null;
  const now = new Date();

  const [full, availRows, flightRows, voteRows, feedRows, me, active, commentRows, budgetRows] = await Promise.all([
    prisma.trip.findUniqueOrThrow({
      where: { id: tripId },
      select: {
        creator: { select: { id: true, name: true, email: true, image: true } },
        collaborators: { orderBy: { joinedAt: "asc" }, select: { role: true, user: { select: { id: true, name: true, email: true, image: true } } } },
      },
    }),
    prisma.tripAvailability.findMany({ where: { tripId }, orderBy: { startDate: "asc" }, select: { userId: true, startDate: true, endDate: true } }),
    prisma.tripMemberFlight.findMany({ where: { tripId } }),
    prisma.groupVote.findMany({ where: { tripId }, select: { userId: true, topic: true, choice: true } }),
    loadFeedRows(tripId),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { homeAirport: true } }),
    loadActiveItinerary(tripId),
    prisma.dayComment.findMany({
      where: { tripId, dayNumber: 0 },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: { id: true, userId: true, body: true, createdAt: true, user: { select: { name: true, email: true } } },
    }),
    prisma.tripMemberBudget.findMany({ where: { tripId }, select: { userId: true, level: true } }),
  ]);

  const people = [
    { ...full.creator, role: "owner" as TripRole },
    ...full.collaborators.filter((c) => c.user.id !== full.creator.id).map((c) => ({ ...c.user, role: c.role as TripRole })),
  ];
  const nameOf = new Map(people.map((p) => [p.id, displayName(p)]));
  const availability = people.map((p) => ({
    userId: p.id,
    name: displayName(p),
    ranges: availRows.filter((r) => r.userId === p.id).map((r) => ({ start: toIsoDate(r.startDate), end: toIsoDate(r.endDate) })),
  }));
  const answered = new Set(availability.filter((a) => a.ranges.length).map((a) => a.userId));
  const members: GroupMember[] = people.map((p) => ({
    userId: p.id,
    name: displayName(p),
    image: p.image,
    role: p.role,
    isMe: p.id === userId,
    answered: answered.has(p.id),
  }));

  const heat = heatmap(window, availability.filter((a) => a.ranges.length)).map((h) => ({
    date: h.date,
    free: h.free.length,
    names: h.free.map((id) => nameOf.get(id) ?? "Someone"),
  }));
  const dateOptions = bestDateOptions({
    windowStart: window.start,
    windowEnd: window.end,
    minDays: trip.minDays,
    maxDays: trip.maxDays,
    people: availability,
  }).map((o) => ({ ...o, cantMakeNames: o.cantMake.map((id) => nameOf.get(id) ?? "Someone") }));

  // Destination
  const candidates = trip.shortlist.length ? trip.shortlist : LIVE;
  const destVotes = voteRows.filter((v) => v.topic === "destination");
  const chosen = stageIndex(stage) > stageIndex("destination") ? (trip.countries[0] ?? null) : null;
  const fits = picked && stage === "destination" ? await destinationFits(candidates, picked) : [];

  // Flights
  const asPart = (v: string | null) => (part.safeParse(v).success ? (v as PartOfDay) : null);
  const homes = new Map((await prisma.user.findMany({ where: { id: { in: people.map((p) => p.id) } }, select: { id: true, homeAirport: true } })).map((u) => [u.id, u.homeAirport]));
  const flights: MemberFlights[] = flightRows.map((f) => ({
    userId: f.userId,
    name: nameOf.get(f.userId) ?? "Someone",
    homeAirport: homes.get(f.userId) ?? null,
    arrivalAirport: f.arrivalAirport,
    arrivalTime: asPart(f.arrivalTime),
    arrivalFlight: f.arrivalFlight,
    departureTime: asPart(f.departureTime),
    departureFlight: f.departureFlight,
  }));
  const travelers = await loadTravelers(tripId);
  const base = { arrivalTime: (asPart(trip.arrivalTime) ?? "Morning") as PartOfDay, departureTime: (asPart(trip.departureTime) ?? "Morning") as PartOfDay };
  const timing = travelers.length ? groupTiming(travelers, base) : null;
  const cityOf = (code: string) => findAirport(code)?.city ?? null;
  const groupAirport = trip.arrivalAirport ?? null;
  const myHome = me.homeAirport ?? (trip.createdBy === userId ? trip.originAirport : null);

  // Routes: the latest set the organizer made, while the group is on the plan step.
  let routes: GroupView["routes"] = null;
  if (stage === "plan") {
    const latest = await prisma.itineraryOption.findFirst({ where: { tripId, dismissed: false }, orderBy: { createdAt: "desc" }, select: { requestId: true } });
    if (latest) {
      const rows = await prisma.itineraryOption.findMany({ where: { requestId: latest.requestId, tripId }, orderBy: { shownPosition: "asc" }, select: { id: true, plan: true } });
      const prefs = (await groupPlanning(tripId, trip.preferences)).prefs;
      const options = rows.flatMap((r) => {
        const plan = asTripPlan(r.plan);
        return plan ? [{ id: r.id, card: planCard(plan, prefs) }] : [];
      });
      const ids = new Set(options.map((o) => o.id));
      const routeVotes = voteRows.filter((v) => v.topic === "route" && ids.has(v.choice));
      routes = {
        options,
        votes: voteState(routeVotes, trip.routeClosesAt, now),
        myVotes: routeVotes.filter((v) => v.userId === userId).map((v) => v.choice),
        closesAt: trip.routeClosesAt?.toISOString() ?? null,
      };
    }
  }

  // My share of the cost, once there's a plan.
  let myCost: PersonCost | null = null;
  let alerts: GroupView["alerts"] = null;
  if (active && picked) {
    const { experiences } = await cachedGroundingContext(trip.countries, picked.start, picked.end);
    const found = await loadTripAlerts({
      tripId,
      days: active.days,
      experiences,
      timezone: active.timezones[active.days[0]?.day_number ?? 1] ?? "UTC",
      confirmed: trip.status === "confirmed",
      now,
    });
    alerts = {
      swaps: Object.entries(found.swaps).map(([day, s]) => ({ ...s, dayNumber: Number(day) })),
      bookBy: found.bookBy,
    };
    const firstCity = active.days[0]?.city;
    const point = firstCity ? cityPoints(experiences).get(firstCity) : undefined;
    const home = homeAirportPoint(myHome);
    myCost = personCost(active.days, home && point ? flightEstimateUsd(haversineKm(home, point)) : null);
  }

  return {
    tripId,
    name: trip.tripName,
    stage,
    isOrganizer: trip.role === "owner",
    myRole: trip.role,
    window,
    minDays: trip.minDays,
    maxDays: trip.maxDays,
    shortlist: trip.shortlist,
    dates: picked,
    deadline: trip.datesDeadline ? toIsoDate(trip.datesDeadline) : null,
    members,
    myRanges: availability.find((a) => a.userId === userId)?.ranges ?? [],
    heat,
    dateOptions,
    missing: members.filter((m) => !m.answered).map((m) => m.name),
    destination: {
      candidates,
      fits,
      votes: voteState(destVotes, trip.destinationClosesAt, now),
      myVotes: destVotes.filter((v) => v.userId === userId).map((v) => v.choice),
      closesAt: trip.destinationClosesAt?.toISOString() ?? null,
      chosen,
    },
    flights: {
      mine: flights.find((f) => f.userId === userId) ?? null,
      myHomeAirport: myHome,
      people: flights,
      elsewhere: arrivingElsewhere(travelers.length ? travelers : flights.map((f) => ({ ...f, arrivalTime: null, departureTime: null })), groupAirport, cityOf),
      timing: timing && {
        arrivalTime: timing.arrivalTime,
        departureTime: timing.departureTime,
        lastIn: timing.lastIn,
        firstOut: timing.firstOut,
        early: timing.early.map((e) => e.name),
        late: timing.late.map((l) => l.name),
      },
      groupAirport,
      findFlightsUrl: picked && chosen
        ? googleFlightsUrl({ from: myHome, to: groupAirport, toCity: trip.startCity || defaultCity(chosen), depart: picked.start, return: picked.end })
        : null,
    },
    routes,
    hasItinerary: !!active,
    alerts,
    budget: (() => {
      const valid = budgetRows.filter((b) => people.some((p) => p.id === b.userId) && isBudgetLevel(b.level));
      const affordable = affordableLevel(valid.map((b) => b.level as BudgetLevel));
      const chosen = isBudgetLevel(trip.budgetLevel) ? trip.budgetLevel : null;
      const level = tripBudgetLevel(chosen, affordable);
      const days = picked ? daysBetween(picked.start, picked.end) : null;
      const mine = valid.find((b) => b.userId === userId)?.level;
      return {
        mine: isBudgetLevel(mine) ? mine : null,
        affordable,
        chosen,
        level,
        answered: valid.length,
        people: people.length,
        perPersonUsd: level && days ? levelTripUsd(level, days) : null,
        days,
      };
    })(),
    myCost,
    feed: feedRows.map((f) => ({ id: f.id, name: displayName(f.user), kind: f.kind, detail: f.detail, createdAt: f.createdAt.toISOString() })),
    comments: commentRows.map((c) => ({ id: c.id, name: displayName(c.user), body: c.body, createdAt: c.createdAt.toISOString(), mine: c.userId === userId })),
    countryName: chosen ? countryFlavor(chosen).name : null,
    today: todayIso(),
  };
}

/**
 * How each candidate country suits the picked dates: places in season,
 * festivals and events, and typical weather in its main city. Grounding is
 * cached in Redis and weather in Open-Meteo's cache, so this is cheap after
 * the first look.
 */
export async function destinationFits(countries: string[], dates: DateRange): Promise<CountryFit[]> {
  const months = tripMonths(dates);
  const all = Array.from({ length: Math.min(daysBetween(dates.start, dates.end), 30) }, (_, i) => addDays(dates.start, i));
  const fits = await Promise.all(
    countries.map(async (code) => {
      const { experiences, events } = await cachedGroundingContext([code], dates.start, dates.end);
      const main = defaultCity(code);
      const point = cityPoints(experiences).get(main) ?? null;
      const weather = point ? await averageWeather(point.lat, point.lng, all).catch(() => null) : null;
      return countryFit({
        code,
        inSeason: inSeasonShare(experiences, months),
        events: [...new Set(events.map((e) => e.name))],
        weather,
      });
    }),
  );
  return fits.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
}

// ── Changing ────────────────────────────────────────────────────────────────

export const groupActionSchema = z.discriminatedUnion("action", [
  /** Any member: replace their own free days (ranges inside the window). */
  z.object({ action: z.literal("availability"), ranges: z.array(z.object({ start: isoDate, end: isoDate })).max(120) }),
  /** Organizer: "add your dates by …" (null clears it). */
  z.object({ action: z.literal("deadline"), date: isoDate.nullable() }),
  /** Organizer: the trip's dates, even if someone never answered. */
  z.object({ action: z.literal("pickDates"), start: isoDate, end: isoDate }),
  /** Any member: their vote on the destination or a route card. */
  // `on` adds or takes back my vote for one choice; people may vote for several.
  z.object({ action: z.literal("vote"), topic: z.enum(["destination", "route"]), choice: z.string().min(1).max(64), on: z.boolean().default(true) }),
  /** Organizer: when a vote closes (null = open until they decide). */
  z.object({ action: z.literal("closes"), topic: z.enum(["destination", "route"]), at: z.string().datetime().nullable() }),
  /** Organizer: the country, whatever the votes say. */
  z.object({ action: z.literal("decideDestination"), country: z.string().length(2).toUpperCase() }),
  /** Organizer: on to the next step now. */
  z.object({ action: z.literal("advance") }),
  /** Any member: the most they're comfortable spending (null clears it). */
  z.object({ action: z.literal("myBudget"), level: z.enum(BUDGET_LEVEL_KEYS).nullable() }),
  /** Organizer: the trip's budget level (null = what the whole group can afford). */
  z.object({ action: z.literal("tripBudget"), level: z.enum(BUDGET_LEVEL_KEYS).nullable() }),
  /** Any member: their home airport (saved on their profile) and their own flights. */
  z.object({
    action: z.literal("flights"),
    homeAirport: iata,
    arrivalAirport: iata,
    arrivalTime: part.nullable(),
    arrivalFlight: z.string().trim().max(16).default(""),
    departureTime: part.nullable(),
    departureFlight: z.string().trim().max(16).default(""),
  }),
]);
export type GroupAction = z.infer<typeof groupActionSchema>;

/** What the whole group can afford: the lowest level any member picked. */
export async function groupAffordableLevel(tripId: string): Promise<BudgetLevel | null> {
  const rows = await prisma.tripMemberBudget.findMany({ where: { tripId }, select: { level: true } });
  return affordableLevel(rows.map((r) => (isBudgetLevel(r.level) ? r.level : null)));
}

/**
 * Keeps the planner's daily budget (trip_preferences.budgetPerDayUsd) on the
 * trip's level: the organizer's pick, else what the group can afford. Leaves
 * it alone when there's no level yet.
 */
export async function syncTripBudget(tripId: string): Promise<void> {
  const trip = await prisma.trip.findUniqueOrThrow({ where: { id: tripId }, select: { budgetLevel: true } });
  const level = tripBudgetLevel(trip.budgetLevel, await groupAffordableLevel(tripId));
  if (!level) return;
  const budgetPerDayUsd = budgetLevelInfo(level).perDayUsd;
  await prisma.tripPreference.upsert({
    where: { tripId },
    create: { tripId, budgetPerDayUsd, dietaryRestrictions: [] },
    update: { budgetPerDayUsd },
  });
}

/**
 * The activity feed: trip_activity plus answers to weather swaps
 * (weather_swap_decisions, phase 5) and plan confirms, undos and switches
 * (plan_confirmations, phase 5.7), newest first.
 */
async function loadFeedRows(tripId: string) {
  const user = { select: { name: true, email: true } };
  const [activity, weather, plan] = await Promise.all([
    prisma.tripActivity.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { id: true, kind: true, detail: true, createdAt: true, user },
    }),
    prisma.weatherSwapDecision.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { id: true, decision: true, dayNumber: true, slot: true, fromPlace: true, toPlace: true, createdAt: true, user },
    }),
    prisma.planConfirmation.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { id: true, action: true, createdAt: true, user },
    }),
  ]);
  const fromPlan = plan.map((p) => ({
    id: p.id,
    kind: p.action === "confirm" ? "plan_confirmed" : p.action === "undo" ? "plan_unconfirmed" : "plan_switched",
    detail: null,
    createdAt: p.createdAt,
    user: p.user,
  }));
  const fromWeather = weather.map((w) => ({
    id: w.id,
    kind: w.decision === "keep" ? "weather_kept" : "weather_swapped",
    detail: `Day ${w.dayNumber} ${w.slot}: ${w.fromPlace} → ${w.toPlace}`,
    createdAt: w.createdAt,
    user: w.user,
  }));
  return [...activity, ...fromWeather, ...fromPlan].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 40);
}

async function log(tripId: string, userId: string, kind: string, detail?: string) {
  await prisma.tripActivity.create({ data: { tripId, userId, kind, detail: detail?.slice(0, 300) ?? null } });
}

const needOrganizer = (trip: GroupTrip) => {
  if (trip.role !== "owner") throw new HttpError(403, "Only the organizer can do that");
};
const needStage = (trip: GroupTrip, ...stages: GroupStage[]) => {
  if (!stages.includes(trip.groupStage)) throw new HttpError(409, "The group has moved on from that step");
};

/**
 * One group change. Validates the body itself (so no caller can skip it) and
 * returns a short JSON body; the page reloads its view after.
 */
export async function runGroupAction(userId: string, tripId: string, input: unknown): Promise<Record<string, unknown>> {
  const parsed = groupActionSchema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  const body: GroupAction = parsed.data;
  const trip = await loadGroupTrip(userId, tripId);
  const window = { start: toIsoDate(trip.windowStart), end: toIsoDate(trip.windowEnd) };

  switch (body.action) {
    case "availability": {
      if (trip.datesPickedAt || trip.groupStage !== "dates") throw new HttpError(409, "The dates are already picked");
      const ranges = normalizeRanges(body.ranges, window);
      const had = await prisma.tripAvailability.count({ where: { tripId, userId } });
      await prisma.$transaction([
        prisma.tripAvailability.deleteMany({ where: { tripId, userId } }),
        prisma.tripAvailability.createMany({
          data: ranges.map((r) => ({ tripId, userId, startDate: new Date(r.start), endDate: new Date(r.end) })),
        }),
      ]);
      if (!had && ranges.length) await log(tripId, userId, "dates_added");
      return { ranges };
    }

    case "deadline": {
      needOrganizer(trip);
      await prisma.trip.update({ where: { id: tripId }, data: { datesDeadline: body.date ? new Date(body.date) : null } });
      if (body.date) await log(tripId, userId, "deadline_set", body.date);
      return { deadline: body.date };
    }

    case "pickDates": {
      needOrganizer(trip);
      needStage(trip, "dates", "destination");
      return pickDates(trip, userId, { start: body.start, end: body.end });
    }

    case "vote": {
      if (body.topic === "destination") {
        needStage(trip, "destination");
        if (trip.destinationClosesAt && trip.destinationClosesAt <= new Date()) throw new HttpError(409, "Voting has closed. The organizer decides");
        const candidates = trip.shortlist.length ? trip.shortlist : LIVE;
        if (!candidates.includes(body.choice)) throw new HttpError(400, "That country isn't on the list");
      } else {
        needStage(trip, "plan");
        if (trip.routeClosesAt && trip.routeClosesAt <= new Date()) throw new HttpError(409, "Voting has closed. The organizer decides");
        const option = await prisma.itineraryOption.findFirst({ where: { id: body.choice, tripId, dismissed: false }, select: { id: true } });
        if (!option) throw new HttpError(400, "That route isn't on offer any more");
      }
      const mine = { tripId, userId, topic: body.topic, choice: body.choice };
      if (!body.on) {
        await prisma.groupVote.deleteMany({ where: mine });
        return { vote: body.choice, on: false };
      }
      // createMany skips a vote that's already there, so a repeated click is harmless.
      const { count } = await prisma.groupVote.createMany({ data: [mine], skipDuplicates: true });
      if (count) await log(tripId, userId, "voted", body.topic === "destination" ? countryFlavor(body.choice).name : "a route");
      return { vote: body.choice, on: true };
    }

    case "closes": {
      needOrganizer(trip);
      const at = body.at ? new Date(body.at) : null;
      await prisma.trip.update({ where: { id: tripId }, data: body.topic === "destination" ? { destinationClosesAt: at } : { routeClosesAt: at } });
      return { closesAt: at?.toISOString() ?? null };
    }

    case "decideDestination": {
      needOrganizer(trip);
      needStage(trip, "destination");
      return decideDestination(trip, userId, body.country);
    }

    case "advance": {
      needOrganizer(trip);
      return advance(trip, userId);
    }

    case "myBudget": {
      if (body.level) {
        await prisma.tripMemberBudget.upsert({
          where: { tripId_userId: { tripId, userId } },
          create: { tripId, userId, level: body.level },
          update: { level: body.level },
        });
      } else {
        await prisma.tripMemberBudget.deleteMany({ where: { tripId, userId } });
      }
      await syncTripBudget(tripId);
      return { saved: true };
    }

    case "tripBudget": {
      needOrganizer(trip);
      await prisma.trip.update({ where: { id: tripId }, data: { budgetLevel: body.level } });
      await syncTripBudget(tripId);
      return { saved: true };
    }

    case "flights": {
      await prisma.$transaction([
        prisma.user.update({ where: { id: userId }, data: { homeAirport: body.homeAirport || null } }),
        prisma.tripMemberFlight.upsert({
          where: { tripId_userId: { tripId, userId } },
          create: {
            tripId,
            userId,
            arrivalAirport: body.arrivalAirport || null,
            arrivalTime: body.arrivalTime,
            arrivalFlight: body.arrivalFlight || null,
            departureTime: body.departureTime,
            departureFlight: body.departureFlight || null,
          },
          update: {
            arrivalAirport: body.arrivalAirport || null,
            arrivalTime: body.arrivalTime,
            arrivalFlight: body.arrivalFlight || null,
            departureTime: body.departureTime,
            departureFlight: body.departureFlight || null,
          },
        }),
      ]);
      const logged = await prisma.tripActivity.count({ where: { tripId, userId, kind: "flights_added" } });
      if (!logged) await log(tripId, userId, "flights_added");
      return { saved: true };
    }
  }
}

async function pickDates(trip: GroupTrip, userId: string, r: DateRange): Promise<Record<string, unknown>> {
  const window = { start: toIsoDate(trip.windowStart), end: toIsoDate(trip.windowEnd) };
  const days = daysBetween(r.start, r.end);
  if (r.start < window.start || r.end > window.end) throw new HttpError(400, "Pick dates inside the group's window");
  if (days < 2 || days > 30) throw new HttpError(400, "A trip has to be 2 to 30 days");
  // A one-country shortlist needs no vote: straight to preferences.
  const only = trip.shortlist.length === 1 ? trip.shortlist[0] : null;
  await prisma.trip.update({
    where: { id: trip.id },
    data: {
      startDate: new Date(r.start),
      endDate: new Date(r.end),
      datesPickedAt: new Date(),
      groupStage: trip.groupStage === "dates" ? (only ? "preferences" : "destination") : trip.groupStage,
      ...(only ? countryFields(only, trip) : {}),
    },
  });
  await log(trip.id, userId, "dates_picked", `${r.start}|${r.end}`);
  if (only) await log(trip.id, userId, "destination_picked", countryFlavor(only).name);
  return { dates: r };
}

/** The trip's country fields for a decided destination, keeping an airport that's already there. */
function countryFields(code: string, trip: { arrivalAirport: string | null }) {
  const city = defaultCity(code);
  const airports = ARRIVAL_AIRPORTS[code] ?? [];
  const keep = airports.some((a) => a.code === trip.arrivalAirport);
  return {
    countries: [code],
    startCountry: code,
    endCountry: code,
    startCity: city,
    endCity: city,
    arrivalAirport: keep ? trip.arrivalAirport : (airports[0]?.code ?? null),
  };
}

async function decideDestination(trip: GroupTrip, userId: string, country: string): Promise<Record<string, unknown>> {
  if (!LIVE.includes(country)) throw new HttpError(400, "That country isn't live yet");
  if (!trip.datesPickedAt) throw new HttpError(409, "Pick the dates first");
  await prisma.trip.update({ where: { id: trip.id }, data: { ...countryFields(country, trip), groupStage: "preferences" } });
  await log(trip.id, userId, "destination_picked", countryFlavor(country).name);
  return { country };
}

/**
 * The organizer moves the group on. Leaving dates without a pick takes the
 * best range; leaving the vote takes the leader. A step with nothing to go on
 * (nobody answered, a tie) asks the organizer to choose instead.
 */
async function advance(trip: GroupTrip, userId: string): Promise<Record<string, unknown>> {
  const stage = trip.groupStage;
  const to = nextStage(stage);
  if (!to) throw new HttpError(409, "This is the last step");
  if (stage === "dates" && !trip.datesPickedAt) {
    const view = await prisma.tripAvailability.findMany({ where: { tripId: trip.id }, select: { userId: true, startDate: true, endDate: true } });
    const byUser = new Map<string, DateRange[]>();
    for (const r of view) (byUser.get(r.userId) ?? byUser.set(r.userId, []).get(r.userId)!).push({ start: toIsoDate(r.startDate), end: toIsoDate(r.endDate) });
    const best = bestDateOptions({
      windowStart: toIsoDate(trip.windowStart),
      windowEnd: toIsoDate(trip.windowEnd),
      minDays: trip.minDays,
      maxDays: trip.maxDays,
      people: [...byUser].map(([id, ranges]) => ({ userId: id, name: "", ranges })),
    })[0];
    if (!best) throw new HttpError(409, "Nobody has added dates yet. Pick the dates yourself first");
    return pickDates(trip, userId, best);
  }
  if (stage === "destination") {
    const votes = await prisma.groupVote.findMany({ where: { tripId: trip.id, topic: "destination" }, select: { choice: true } });
    const state = voteState(votes, trip.destinationClosesAt, new Date());
    if (!state.leader) throw new HttpError(409, state.tie ? "It's a tie. Pick the country yourself" : "Nobody has voted yet. Pick the country yourself");
    return decideDestination(trip, userId, state.leader);
  }
  await prisma.trip.update({ where: { id: trip.id }, data: { groupStage: to } });
  await log(trip.id, userId, "stage", to);
  return { stage: to };
}
