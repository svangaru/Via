import { prisma } from "./client";
import { toIsoDate } from "@via/core/dates";
import type { ExperienceContext, EventContext } from "@via/core/types";

/** Every curated place for one country (by ISO code), most popular first. */
export async function loadCountryExperiences(code: string): Promise<ExperienceContext[]> {
  const country = await prisma.country.findUnique({ where: { code }, select: { id: true } });
  if (!country) return [];
  const rows = await prisma.countryExperience.findMany({
    where: { countryId: country.id },
    orderBy: [{ popularityScore: "desc" }, { name: "asc" }],
    include: { tags: { include: { tag: { select: { slug: true } } } } },
  });
  return rows.map((e) => ({
    id: e.id,
    name: e.name,
    city: e.locationCity,
    country_code: code,
    category: e.category,
    cost_usd: Number(e.avgCostUsd),
    hours: Number(e.durationHours),
    popularity: Number(e.popularityScore),
    lat: Number(e.locationLat),
    lng: Number(e.locationLng),
    description: e.description,
    price_level: e.priceLevel,
    effort: e.effort,
    best_time_of_day: e.bestTimeOfDay,
    kid_friendly: e.kidFriendly,
    wheelchair_accessible: e.wheelchairAccessible,
    dietary_options: e.dietaryOptions,
    best_months: e.bestMonths,
    tags: e.tags.map((t) => t.tag.slug).sort(),
    requires_booking: e.requiresBooking,
    book_ahead_days: e.bookAheadDays,
    booking_url: e.bookingUrl,
    booking_notes: e.bookingNotes,
    timezone: e.timezone,
    setting: e.setting,
  }));
}

/** Live events in these countries that overlap [startDate, endDate]. */
export async function loadEvents(countryCodes: string[], startDate: string, endDate: string): Promise<EventContext[]> {
  if (countryCodes.length === 0) return [];
  const rows = await prisma.liveEvent.findMany({
    where: {
      country: { code: { in: countryCodes } },
      startDate: { lte: new Date(endDate) },
      endDate: { gte: new Date(startDate) },
    },
    orderBy: { startDate: "asc" },
  });
  return rows.map((e) => ({
    id: e.id,
    name: e.name,
    city: e.city,
    category: e.category,
    start: toIsoDate(e.startDate),
    end: toIsoDate(e.endDate),
    cost_usd: e.estimatedCostUsd ? Number(e.estimatedCostUsd) : 0,
    url: e.ticketUrl ?? "#",
    source: e.source,
    description: e.description ?? "",
    starts_at: e.startsAt ? e.startsAt.toISOString() : null,
    timezone: e.timezone,
    confirmed: e.isVerified,
  }));
}

/**
 * Assembles the DB grounding context for generation: every experience for the
 * selected countries plus live events that overlap the trip dates. The model
 * routes and narrates over real rows instead of inventing places.
 * (Cached per country in @via/integrations/grounding-cache.)
 */
export async function assembleGroundingContext(
  countryCodes: string[],
  startDate: string,
  endDate: string,
): Promise<{ experiences: ExperienceContext[]; events: EventContext[] }> {
  const [perCountry, events] = await Promise.all([
    Promise.all(countryCodes.map(loadCountryExperiences)),
    loadEvents(countryCodes, startDate, endDate),
  ]);
  return { experiences: perCountry.flat(), events };
}
