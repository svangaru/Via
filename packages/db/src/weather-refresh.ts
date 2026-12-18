import { prisma } from "./client";
import { addDays } from "@via/core/dates";
import { FORECAST_DAYS } from "@via/core/weather";

/**
 * Days the daily weather cron refreshes (phase 5.7): the current version of
 * confirmed trips only, from today through the forecast window. Unconfirmed
 * trips keep the notes they were planned with.
 */
export async function forecastDaysToRefresh(today: string) {
  return prisma.itineraryDay.findMany({
    where: {
      itinerary: { isActive: true, trip: { status: "confirmed" } },
      date: { gte: new Date(today), lte: new Date(addDays(today, FORECAST_DAYS - 1)) },
    },
    select: { id: true, city: true, date: true, weatherNote: true, itinerary: { select: { tripId: true } } },
  });
}
