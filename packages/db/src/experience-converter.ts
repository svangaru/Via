/**
 * Converts between ExperienceContext (API model) and CountryExperience (DB model).
 * Handles type mismatches and missing fields gracefully.
 */

import type { CountryExperience } from "@prisma/client";
import type { ExperienceContext } from "@via/core/types";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * Convert an ExperienceContext (API) to CountryExperience (DB model).
 * For fields missing in the API, uses sensible defaults.
 */
export function contextToExperience(
  ctx: ExperienceContext,
  countryId: string,
): CountryExperience {
  return {
    id: ctx.id,
    countryId,
    name: ctx.name,
    category: ctx.category,
    description: ctx.description,
    locationCity: ctx.city,
    locationLat: new Decimal(ctx.lat),
    locationLng: new Decimal(ctx.lng),
    avgCostUsd: new Decimal(ctx.cost_usd),
    durationHours: new Decimal(ctx.hours),
    bestSeason: [], // Not in API context; defaults to empty (available year-round)
    accessibility: new Decimal(5), // Default: moderate accessibility
    popularityScore: new Decimal(ctx.popularity),
    sourceUrl: null, // Not in API context
    lastVerified: new Date(), // Set to now
    createdAt: new Date(),
    setting: null,
    priceLevel: ctx.price_level ?? null,
    groupFit: [],
    effort: ctx.effort ?? null,
    bestTimeOfDay: (ctx.best_time_of_day ?? []) as CountryExperience["bestTimeOfDay"],
    kidFriendly: ctx.kid_friendly ?? null,
    wheelchairAccessible: ctx.wheelchair_accessible ?? null,
    dietaryOptions: ctx.dietary_options ?? [],
    bestMonths: ctx.best_months ?? [],
    requiresBooking: ctx.requires_booking ?? false,
    bookAheadDays: ctx.book_ahead_days ?? null,
    bookingUrl: ctx.booking_url ?? null,
    bookingNotes: ctx.booking_notes ?? null,
    timezone: ctx.timezone ?? "UTC",
    googlePlaceId: null,
  };
}

/**
 * Batch convert ExperienceContext[] to CountryExperience[].
 */
export function contextToExperiences(
  contexts: ExperienceContext[],
  countryId: string,
): CountryExperience[] {
  return contexts.map((ctx) => contextToExperience(ctx, countryId));
}
