import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./client";
import { toIsoDate } from "@via/core/dates";
import { codeForCountryName } from "@via/core/constants";
import type { Itinerary, ItineraryDay } from "@via/core/itinerary/schema";
import type { EventContext, ExperienceContext } from "@via/core/types";

/**
 * Persists a generated itinerary and its days. Marks any prior itineraries for
 * the trip inactive so `is_active` always points at the latest. Persists
 * raw_prompt + raw_response for debuggability (CLAUDE.md rule 2). Links each day
 * to the experiences/events it references for downstream joins.
 */
export async function persistItinerary(params: {
  tripId: string;
  itinerary: Itinerary;
  /** The Claude model that wrote it, or "planner" / "mock" when none did. */
  modelVersion: string;
  /** claude | planner | cache | mock */
  generationSource: string;
  rawPrompt: string;
  rawResponse: string;
  experiences: ExperienceContext[];
  events: EventContext[];
  /** Phase 5.7: a planner draft Claude is still writing (replaceDraftWithText finishes it). */
  writing?: boolean;
}): Promise<string> {
  const {
    tripId,
    itinerary,
    modelVersion,
    generationSource,
    rawPrompt,
    rawResponse,
    experiences,
    events,
    writing = false,
  } = params;

  const expByName = new Map(experiences.map((e) => [e.name, e.id]));
  const eventByName = new Map(events.map((e) => [e.name, e.id]));
  const zoneFor = await dayTimezoneResolver(experiences);

  // Four bulk inserts, with ids made here so links can be written in bulk too.
  // Writing a row per day and per place took ~65 round trips for a 16-day trip
  // and outlived Prisma's 5 s transaction timeout ("Transaction not found").
  const itineraryId = randomUUID();
  const dayRows: Prisma.ItineraryDayCreateManyInput[] = [];
  const placeLinks: Prisma.ItineraryDayExperienceCreateManyInput[] = [];
  const eventLinks: Prisma.ItineraryDayEventCreateManyInput[] = [];
  for (const day of itinerary) {
    const id = randomUUID();
    dayRows.push({
      id,
      ...itineraryDayToRow(itineraryId, day),
      timezone: zoneFor(day),
    });
    for (const experienceId of collectExperienceIds(day, expByName)) {
      placeLinks.push({ itineraryDayId: id, experienceId });
    }
    const eventId = day.event_highlight
      ? eventByName.get(day.event_highlight.name)
      : undefined;
    if (eventId) eventLinks.push({ itineraryDayId: id, eventId });
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.itinerary.updateMany({
        where: { tripId },
        data: { isActive: false },
      });
      // Generated now; a finished trip keeps `completed`. A new plan is not
      // the one the group confirmed, so a confirmed trip goes back to planning.
      await tx.trip.updateMany({
        where: { id: tripId, status: { not: "completed" } },
        data: { status: "planning", confirmedAt: null, confirmedBy: null },
      });
      await tx.itinerary.create({
        data: {
          id: itineraryId,
          tripId,
          modelVersion,
          generationSource,
          rawPrompt,
          rawResponse,
          isActive: true,
          writingSince: writing ? new Date() : null,
        },
        select: { id: true },
      });
      await tx.itineraryDay.createMany({ data: dayRows });
      if (placeLinks.length)
        await tx.itineraryDayExperience.createMany({ data: placeLinks });
      if (eventLinks.length)
        await tx.itineraryDayEvent.createMany({ data: eventLinks });
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
  return itineraryId;
}

function itineraryDayToRow(itineraryId: string, day: ItineraryDay) {
  return {
    itineraryId,
    dayNumber: day.day_number,
    date: new Date(day.date),
    countryCode: countryCodeFor(day.country),
    city: day.city,
    dayTheme: day.day_theme,
    morningActivity: JSON.stringify(day.morning),
    afternoonActivity: JSON.stringify(day.afternoon),
    eveningActivity: JSON.stringify(day.evening),
    accommodationType: day.accommodation.type,
    accommodationNotes: JSON.stringify(day.accommodation),
    transportFromPrev: day.transport_from_previous
      ? JSON.stringify(day.transport_from_previous)
      : null,
    estimatedCostUsd: day.daily_total_cost_usd,
    tips: [day.local_tip].filter(Boolean),
    weatherNote: day.weather_note ?? null,
    ...(day.alternates ? { alternates: day.alternates as Prisma.InputJsonValue } : {}),
  };
}

function collectExperienceIds(
  day: ItineraryDay,
  byName: Map<string, string>,
): string[] {
  const ids = new Set<string>();
  for (const slot of [day.morning, day.afternoon, day.evening]) {
    const id = byName.get(slot.activity);
    if (id) ids.add(id);
  }
  return [...ids];
}

function countryCodeFor(name: string): string {
  return codeForCountryName(name);
}

/**
 * A day's zone: the zone of an experience in its city when we have one, else
 * the country's default zone.
 */
async function dayTimezoneResolver(
  experiences: ExperienceContext[],
): Promise<(day: ItineraryDay) => string> {
  const byCity = new Map<string, string>();
  for (const e of experiences) {
    if (e.timezone && !byCity.has(e.city)) byCity.set(e.city, e.timezone);
  }
  const countries = await prisma.country.findMany({
    select: { code: true, timezone: true },
  });
  const byCountry = new Map(countries.map((c) => [c.code, c.timezone]));
  return (day) =>
    byCity.get(day.city) ?? byCountry.get(countryCodeFor(day.country)) ?? "UTC";
}

/** Replaces a single day (by dayNumber) within an active itinerary in place. */
export async function replaceItineraryDay(params: {
  itineraryId: string;
  day: ItineraryDay;
  experiences: ExperienceContext[];
  events: EventContext[];
}): Promise<void> {
  const { itineraryId, day, experiences, events } = params;
  const expByName = new Map(experiences.map((e) => [e.name, e.id]));
  const eventByName = new Map(events.map((e) => [e.name, e.id]));
  const zoneFor = await dayTimezoneResolver(experiences);

  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.itineraryDay.findFirst({
        where: { itineraryId, dayNumber: day.day_number },
      });
      if (!existing)
        throw new Error(`Day ${day.day_number} not found for itinerary`);

      await tx.itineraryDayExperience.deleteMany({
        where: { itineraryDayId: existing.id },
      });
      await tx.itineraryDayEvent.deleteMany({
        where: { itineraryDayId: existing.id },
      });

      const row = {
        ...itineraryDayToRow(itineraryId, day),
        // A redone day keeps its weather until the next refresh.
        weatherNote: day.weather_note ?? existing.weatherNote,
        timezone: zoneFor(day),
      };
      await tx.itineraryDay.update({ where: { id: existing.id }, data: row });

      for (const experienceId of collectExperienceIds(day, expByName)) {
        await tx.itineraryDayExperience.create({
          data: { itineraryDayId: existing.id, experienceId },
        });
      }
      if (day.event_highlight) {
        const eventId = eventByName.get(day.event_highlight.name);
        if (eventId) {
          await tx.itineraryDayEvent.create({
            data: { itineraryDayId: existing.id, eventId },
          });
        }
      }
    },
    { timeout: 20_000 },
  );
}

type PersistedDay = Prisma.ItineraryDayGetPayload<object>;

/** Reconstructs wire-shape day objects from the persisted JSON columns. */
function toWireDays(days: PersistedDay[]): Itinerary {
  return days.map((d) => ({
    day_number: d.dayNumber,
    date: toIsoDate(d.date),
    country: d.countryCode,
    city: d.city,
    day_theme: d.dayTheme,
    morning: JSON.parse(d.morningActivity),
    afternoon: JSON.parse(d.afternoonActivity),
    evening: JSON.parse(d.eveningActivity),
    transport_from_previous: d.transportFromPrev
      ? JSON.parse(d.transportFromPrev)
      : null,
    accommodation: d.accommodationNotes
      ? JSON.parse(d.accommodationNotes)
      : {
          type: d.accommodationType ?? "hotel",
          name: "",
          area: "",
          est_cost_per_night_usd: 0,
        },
    daily_total_cost_usd: d.estimatedCostUsd ? Number(d.estimatedCostUsd) : 0,
    local_tip: d.tips[0] ?? "",
    event_highlight: null,
    ...(d.weatherNote ? { weather_note: d.weatherNote } : {}),
    ...(d.alternates ? { alternates: d.alternates as ItineraryDay["alternates"] } : {}),
  }));
}

/** Loads the active itinerary for a trip as wire-shape days. */
/** Whether the trip already has an itinerary (a new run should then be fresh, not cached). */
export async function hasActiveItinerary(tripId: string): Promise<boolean> {
  return (
    (await prisma.itinerary.count({ where: { tripId, isActive: true } })) > 0
  );
}

export async function loadActiveItinerary(
  tripId: string,
  /** Load this version instead of the current one (it must belong to the trip). */
  versionId?: string,
): Promise<{
  itineraryId: string;
  engineModel: string;
  shareToken: string | null;
  days: Itinerary;
  /** IANA zone per day number. */
  timezones: Record<number, string>;
  /** Phase 5.7: when Claude started writing this planner draft; null once written. */
  writingSince: string | null;
} | null> {
  const itin = await prisma.itinerary.findFirst({
    where: versionId ? { tripId, id: versionId } : { tripId, isActive: true },
    include: { days: { orderBy: { dayNumber: "asc" } } },
  });
  if (!itin) return null;
  return {
    itineraryId: itin.id,
    engineModel: itin.modelVersion,
    shareToken: itin.shareToken,
    days: toWireDays(itin.days),
    timezones: dayTimezones(itin.days),
    writingSince: itin.writingSince?.toISOString() ?? null,
  };
}

/**
 * Instant plans (phase 5.7): replaces a planner draft's text with the written
 * version in place (same itinerary id and day rows, so no new version: it's
 * the same plan with its details written) and clears the writing marker. The
 * caller keeps the same days and places (mergeWrittenDays). Does nothing if
 * the draft is gone or already finished. Returns whether it was replaced.
 */
export async function replaceDraftWithText(params: {
  itineraryId: string;
  itinerary: Itinerary;
  modelVersion: string;
  generationSource: string;
  rawPrompt: string;
  rawResponse: string;
  experiences: ExperienceContext[];
  events: EventContext[];
}): Promise<boolean> {
  const { itineraryId, itinerary, experiences, events } = params;
  const expByName = new Map(experiences.map((e) => [e.name, e.id]));
  const eventByName = new Map(events.map((e) => [e.name, e.id]));
  return prisma.$transaction(
    async (tx) => {
      const draft = await tx.itinerary.findUnique({
        where: { id: itineraryId },
        select: { writingSince: true, days: { select: { id: true, dayNumber: true, timezone: true } } },
      });
      if (!draft?.writingSince) return false;
      const rowByDay = new Map(draft.days.map((d) => [d.dayNumber, d]));
      const ids = draft.days.map((d) => d.id);
      await tx.itineraryDayExperience.deleteMany({ where: { itineraryDayId: { in: ids } } });
      await tx.itineraryDayEvent.deleteMany({ where: { itineraryDayId: { in: ids } } });
      const placeLinks: Prisma.ItineraryDayExperienceCreateManyInput[] = [];
      const eventLinks: Prisma.ItineraryDayEventCreateManyInput[] = [];
      for (const day of itinerary) {
        const row = rowByDay.get(day.day_number);
        if (!row) continue;
        await tx.itineraryDay.update({
          where: { id: row.id },
          data: { ...itineraryDayToRow(itineraryId, day), timezone: row.timezone },
        });
        for (const experienceId of collectExperienceIds(day, expByName)) placeLinks.push({ itineraryDayId: row.id, experienceId });
        const eventId = day.event_highlight ? eventByName.get(day.event_highlight.name) : undefined;
        if (eventId) eventLinks.push({ itineraryDayId: row.id, eventId });
      }
      if (placeLinks.length) await tx.itineraryDayExperience.createMany({ data: placeLinks, skipDuplicates: true });
      if (eventLinks.length) await tx.itineraryDayEvent.createMany({ data: eventLinks, skipDuplicates: true });
      // Last, so the update broadcast (live updates) comes once everything is written.
      await tx.itinerary.update({
        where: { id: itineraryId },
        data: {
          modelVersion: params.modelVersion,
          generationSource: params.generationSource,
          rawPrompt: params.rawPrompt,
          rawResponse: params.rawResponse,
          writingSince: null,
        },
      });
      return true;
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/** Ends a draft's writing without new text (phase 5.7: Claude failed; the planner's version stays). */
export async function finishDraft(itineraryId: string): Promise<void> {
  await prisma.itinerary.updateMany({ where: { id: itineraryId, writingSince: { not: null } }, data: { writingSince: null } });
}

/**
 * Loads a publicly shared itinerary by its share token, with its trip and
 * preferences. Returns null if the token is unknown or sharing was revoked.
 */
export async function loadSharedItinerary(shareToken: string) {
  const itin = await prisma.itinerary.findUnique({
    where: { shareToken },
    include: {
      trip: { include: { preferences: true } },
      days: { orderBy: { dayNumber: "asc" } },
    },
  });
  if (!itin || !itin.isShared) return null;
  return {
    trip: itin.trip,
    days: toWireDays(itin.days),
    timezones: dayTimezones(itin.days),
  };
}

function dayTimezones(days: PersistedDay[]): Record<number, string> {
  return Object.fromEntries(days.map((d) => [d.dayNumber, d.timezone]));
}

export interface ItineraryVersion {
  id: string;
  createdAt: string;
  isActive: boolean;
  /** claude | planner | cache | mock | edit | unknown */
  source: string;
  /** What an edit changed; null for generated versions. */
  note: string | null;
}

/** Every itinerary generated for a trip, newest first. */
export async function listItineraryVersions(tripId: string): Promise<ItineraryVersion[]> {
  const rows = await prisma.itinerary.findMany({
    where: { tripId },
    orderBy: { generatedAt: "desc" },
    select: { id: true, generatedAt: true, isActive: true, generationSource: true, changeNote: true },
  });
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.generatedAt.toISOString(),
    isActive: r.isActive,
    source: r.generationSource,
    note: r.changeNote,
  }));
}

/** Makes an older itinerary the trip's current one. */
export async function activateItinerary(tripId: string, itineraryId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.itinerary.findFirst({ where: { id: itineraryId, tripId }, select: { id: true } });
    if (!target) return false;
    await tx.itinerary.updateMany({ where: { tripId }, data: { isActive: false } });
    await tx.itinerary.update({ where: { id: itineraryId }, data: { isActive: true } });
    return true;
  });
}

/**
 * Saves an edit (a slot swap, skip, move, re-plan, weather swap or day redo)
 * as a new version of the trip (phase 5.5), so the traveler can switch back.
 * `days` is the whole itinerary after the edit. Unchanged days keep their
 * event links and zones; the new version becomes current and takes over the
 * share link, so a link already sent keeps working.
 */
export async function saveEditedVersion(params: {
  tripId: string;
  /** The version that was edited (normally the current one). */
  baseItineraryId: string;
  days: Itinerary;
  /** Days that changed (their links are worked out again). */
  changedDays: number[];
  changeNote: string;
  experiences: ExperienceContext[];
  events: EventContext[];
}): Promise<string> {
  const { tripId, baseItineraryId, days, changedDays, changeNote, experiences, events } = params;
  const base = await prisma.itinerary.findFirst({
    where: { id: baseItineraryId, tripId },
    include: { days: { include: { events: true } } },
  });
  if (!base) throw new Error("Version not found");
  const baseByDay = new Map(base.days.map((d) => [d.dayNumber, d]));
  const changed = new Set(changedDays);
  const expByName = new Map(experiences.map((e) => [e.name, e.id]));
  const eventByName = new Map(events.map((e) => [e.name, e.id]));
  const zoneFor = await dayTimezoneResolver(experiences);

  const itineraryId = randomUUID();
  const dayRows: Prisma.ItineraryDayCreateManyInput[] = [];
  const placeLinks: Prisma.ItineraryDayExperienceCreateManyInput[] = [];
  const eventLinks: Prisma.ItineraryDayEventCreateManyInput[] = [];
  for (const day of days) {
    const id = randomUUID();
    const before = baseByDay.get(day.day_number);
    dayRows.push({
      id,
      ...itineraryDayToRow(itineraryId, day),
      weatherNote: day.weather_note ?? before?.weatherNote ?? null,
      timezone: before?.timezone ?? zoneFor(day),
      isLocked: before?.isLocked ?? false,
      ...(day.alternates ? {} : before?.alternates ? { alternates: before.alternates as Prisma.InputJsonValue } : {}),
    });
    for (const experienceId of collectExperienceIds(day, expByName)) placeLinks.push({ itineraryDayId: id, experienceId });
    if (changed.has(day.day_number) && day.event_highlight) {
      const eventId = eventByName.get(day.event_highlight.name);
      if (eventId) eventLinks.push({ itineraryDayId: id, eventId });
    } else {
      for (const link of before?.events ?? []) eventLinks.push({ itineraryDayId: id, eventId: link.eventId });
    }
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.itinerary.updateMany({ where: { tripId }, data: { isActive: false } });
      // The share link follows the current version.
      if (base.shareToken) await tx.itinerary.update({ where: { id: base.id }, data: { shareToken: null } });
      await tx.itinerary.create({
        data: {
          id: itineraryId,
          tripId,
          modelVersion: base.modelVersion,
          generationSource: "edit",
          rawPrompt: "",
          rawResponse: `[edit] ${changeNote}`,
          changeNote: changeNote.slice(0, 200),
          isActive: true,
          shareToken: base.shareToken,
          isShared: base.isShared,
          sharedAt: base.sharedAt,
        },
        select: { id: true },
      });
      await tx.itineraryDay.createMany({ data: dayRows });
      if (placeLinks.length) await tx.itineraryDayExperience.createMany({ data: placeLinks, skipDuplicates: true });
      if (eventLinks.length) await tx.itineraryDayEvent.createMany({ data: eventLinks, skipDuplicates: true });
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
  return itineraryId;
}

export type PlanChangeKind = "swap" | "slot_redo" | "skip" | "move" | "replan" | "weather_swap";
/** "missed" (couldn't make it) is kept apart from "didnt_want" (a dislike) for phase 9. */
export type PlanChangeReason = "didnt_want" | "missed" | "running_late" | "weather" | "other";

export interface PlanChangeRecord {
  tripId: string;
  userId: string;
  itineraryId: string | null;
  dayNumber: number;
  slot: "morning" | "afternoon" | "evening" | null;
  kind: PlanChangeKind;
  reason: PlanChangeReason;
  oldPlace: string | null;
  newPlace: string | null;
}

/** Logs slot changes for phase 9. Never throws: a logging failure must not undo the edit. */
export async function logPlanChanges(rows: PlanChangeRecord[]): Promise<void> {
  if (!rows.length) return;
  try {
    await prisma.planChange.createMany({
      data: rows.map((r) => ({
        ...r,
        oldPlace: r.oldPlace?.slice(0, 200) ?? null,
        newPlace: r.newPlace?.slice(0, 200) ?? null,
      })),
    });
  } catch (err) {
    console.error("[plan changes] could not log:", err instanceof Error ? err.message : err);
  }
}

/**
 * Writes saved backups onto a version's days in place (phase 5.7: backups are
 * saved when a trip is confirmed). Not an itinerary edit: the slots don't
 * change, the same way the weather cron writes notes in place. Later versions
 * carry them forward (saveEditedVersion).
 */
export async function setDayAlternates(itineraryId: string, byDay: Record<number, Prisma.InputJsonValue>): Promise<void> {
  const entries = Object.entries(byDay);
  if (!entries.length) return;
  await prisma.$transaction(
    entries.map(([dayNumber, alternates]) =>
      prisma.itineraryDay.updateMany({ where: { itineraryId, dayNumber: Number(dayNumber) }, data: { alternates } }),
    ),
  );
}
