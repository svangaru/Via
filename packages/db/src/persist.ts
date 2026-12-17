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
}): Promise<string> {
  const { tripId, itinerary, modelVersion, generationSource, rawPrompt, rawResponse, experiences, events } = params;

  const expByName = new Map(experiences.map((e) => [e.name, e.id]));
  const eventByName = new Map(events.map((e) => [e.name, e.id]));
  const zoneFor = await dayTimezoneResolver(experiences);

  return prisma.$transaction(async (tx) => {
    await tx.itinerary.updateMany({ where: { tripId }, data: { isActive: false } });

    const itin = await tx.itinerary.create({
      data: { tripId, modelVersion, generationSource, rawPrompt, rawResponse, isActive: true },
    });

    for (const day of itinerary) {
      const created = await tx.itineraryDay.create({
        data: { ...itineraryDayToRow(itin.id, day), timezone: zoneFor(day) },
      });

      const expIds = collectExperienceIds(day, expByName);
      for (const experienceId of expIds) {
        await tx.itineraryDayExperience.create({
          data: { itineraryDayId: created.id, experienceId },
        });
      }

      if (day.event_highlight) {
        const eventId = eventByName.get(day.event_highlight.name);
        if (eventId) {
          await tx.itineraryDayEvent.create({
            data: { itineraryDayId: created.id, eventId },
          });
        }
      }
    }

    return itin.id;
  });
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
  };
}

function collectExperienceIds(day: ItineraryDay, byName: Map<string, string>): string[] {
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
  const countries = await prisma.country.findMany({ select: { code: true, timezone: true } });
  const byCountry = new Map(countries.map((c) => [c.code, c.timezone]));
  return (day) => byCity.get(day.city) ?? byCountry.get(countryCodeFor(day.country)) ?? "UTC";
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

  await prisma.$transaction(async (tx) => {
    const existing = await tx.itineraryDay.findFirst({
      where: { itineraryId, dayNumber: day.day_number },
    });
    if (!existing) throw new Error(`Day ${day.day_number} not found for itinerary`);

    await tx.itineraryDayExperience.deleteMany({ where: { itineraryDayId: existing.id } });
    await tx.itineraryDayEvent.deleteMany({ where: { itineraryDayId: existing.id } });

    const row = { ...itineraryDayToRow(itineraryId, day), timezone: zoneFor(day) };
    await tx.itineraryDay.update({ where: { id: existing.id }, data: row });

    for (const experienceId of collectExperienceIds(day, expByName)) {
      await tx.itineraryDayExperience.create({
        data: { itineraryDayId: existing.id, experienceId },
      });
    }
    if (day.event_highlight) {
      const eventId = eventByName.get(day.event_highlight.name);
      if (eventId) {
        await tx.itineraryDayEvent.create({ data: { itineraryDayId: existing.id, eventId } });
      }
    }
  });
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
    transport_from_previous: d.transportFromPrev ? JSON.parse(d.transportFromPrev) : null,
    accommodation: d.accommodationNotes
      ? JSON.parse(d.accommodationNotes)
      : { type: d.accommodationType ?? "hotel", name: "", area: "", est_cost_per_night_usd: 0 },
    daily_total_cost_usd: d.estimatedCostUsd ? Number(d.estimatedCostUsd) : 0,
    local_tip: d.tips[0] ?? "",
    event_highlight: null,
  }));
}

/** Loads the active itinerary for a trip as wire-shape days. */
/** Whether the trip already has an itinerary (a new run should then be fresh, not cached). */
export async function hasActiveItinerary(tripId: string): Promise<boolean> {
  return (await prisma.itinerary.count({ where: { tripId, isActive: true } })) > 0;
}

export async function loadActiveItinerary(tripId: string): Promise<{
  itineraryId: string;
  engineModel: string;
  shareToken: string | null;
  days: Itinerary;
  /** IANA zone per day number. */
  timezones: Record<number, string>;
} | null> {
  const itin = await prisma.itinerary.findFirst({
    where: { tripId, isActive: true },
    include: { days: { orderBy: { dayNumber: "asc" } } },
  });
  if (!itin) return null;
  return {
    itineraryId: itin.id,
    engineModel: itin.modelVersion,
    shareToken: itin.shareToken,
    days: toWireDays(itin.days),
    timezones: dayTimezones(itin.days),
  };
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
  return { trip: itin.trip, days: toWireDays(itin.days), timezones: dayTimezones(itin.days) };
}

function dayTimezones(days: PersistedDay[]): Record<number, string> {
  return Object.fromEntries(days.map((d) => [d.dayNumber, d.timezone]));
}
