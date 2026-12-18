import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@via/db/client";
import { toIsoDate, todayIso } from "@via/core/dates";
import { forecastDaysToRefresh } from "@via/db/weather-refresh";
import { cityDays, weatherNotes } from "@via/integrations/weather";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily (Vercel Cron, see vercel.json): days of confirmed trips' current
 * itineraries (phase 5.7) that are now inside Open-Meteo's 16-day window get
 * the forecast in place of typical weather, refreshed each day after that. Vercel sends
 * `Authorization: Bearer $CRON_SECRET`; anything else gets a 401.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const today = todayIso(new Date());
  const days = await forecastDaysToRefresh(today);
  if (!days.length) return NextResponse.json({ days: 0, updated: 0 });

  const cities = [...new Set(days.map((d) => d.city))];
  const points = await prisma.countryExperience.groupBy({
    by: ["locationCity"],
    where: { locationCity: { in: cities } },
    _avg: { locationLat: true, locationLng: true },
  });
  const pointByCity = new Map(
    points.map((p) => [p.locationCity, { lat: Number(p._avg.locationLat), lng: Number(p._avg.locationLng) }]),
  );

  const wanted = days.map((d) => ({ id: d.id, city: d.city, weatherNote: d.weatherNote, date: toIsoDate(d.date) }));
  const notes = await weatherNotes(cityDays(wanted, pointByCity), today);
  const changes = wanted.flatMap((d) => {
    const note = notes.get(`${d.city}|${d.date}`);
    return note && note !== d.weatherNote ? [{ id: d.id, note }] : [];
  });

  for (let i = 0; i < changes.length; i += 100) {
    await prisma.$transaction(
      changes.slice(i, i + 100).map((c) =>
        prisma.itineraryDay.update({ where: { id: c.id }, data: { weatherNote: c.note } }),
      ),
    );
  }
  return NextResponse.json({ days: days.length, cities: cities.length, updated: changes.length });
}
