import { prisma } from "./client";
import { toIsoDate } from "@via/core/dates";
import type { ExperienceContext, EventContext } from "@via/core/types";

/**
 * Assembles the DB grounding context for generation: every experience for the
 * selected countries plus live events that overlap the trip dates. This is the
 * grounding layer — the model routes/narrates over real rows rather than
 * hallucinating places, which also keeps prompts compact and cheap.
 */
export async function assembleGroundingContext(
  countryCodes: string[],
  startDate: string,
  endDate: string,
): Promise<{ experiences: ExperienceContext[]; events: EventContext[] }> {
  const countries = await prisma.country.findMany({
    where: { code: { in: countryCodes } },
    select: { id: true, code: true },
  });
  const countryIds = countries.map((c) => c.id);
  const codeById = new Map(countries.map((c) => [c.id, c.code]));
  if (countryIds.length === 0) return { experiences: [], events: [] };

  const [experienceRows, eventRows] = await Promise.all([
    prisma.countryExperience.findMany({
      where: { countryId: { in: countryIds } },
      orderBy: { popularityScore: "desc" },
      include: { tags: { include: { tag: { select: { slug: true } } } } },
    }),
    prisma.liveEvent.findMany({
      // events that overlap [startDate, endDate]: start <= end AND end >= start
      where: {
        countryId: { in: countryIds },
        startDate: { lte: new Date(endDate) },
        endDate: { gte: new Date(startDate) },
      },
      orderBy: { startDate: "asc" },
    }),
  ]);

  const experiences: ExperienceContext[] = experienceRows.map((e) => ({
    id: e.id,
    name: e.name,
    city: e.locationCity,
    country_code: codeById.get(e.countryId),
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
    tags: e.tags.map((t) => t.tag.slug),
    requires_booking: e.requiresBooking,
    book_ahead_days: e.bookAheadDays,
    booking_url: e.bookingUrl,
    booking_notes: e.bookingNotes,
    timezone: e.timezone,
  }));

  const events: EventContext[] = eventRows.map((e) => ({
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
  }));

  return { experiences, events };
}
