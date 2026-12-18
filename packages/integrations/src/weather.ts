import { todayIso } from "@via/core/dates";
import type { Itinerary } from "@via/core/itinerary/schema";
import {
  forecastFor,
  inForecastWindow,
  typicalFor,
  typicalRange,
  weatherNote,
  FORECAST_DAYS,
  type DailySeries,
  type DayWeather,
} from "@via/core/weather";
import { getRedis } from "./redis";

/**
 * Open-Meteo client (free, no key; non-commercial use, CC BY 4.0 attribution).
 * One forecast call and at most one archive call per city, cached in Redis:
 * forecasts for 3 hours, typical weather for 30 days. Every failure is
 * swallowed: a day without weather is fine, a trip that fails over it is not.
 */

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";
const FETCH_TIMEOUT_MS = 5_000;
const FORECAST_TTL_S = 3 * 60 * 60;
const TYPICAL_TTL_S = 30 * 24 * 60 * 60;
const PREFIX = "via:wx:v1:";

export interface CityDay {
  city: string;
  date: string;
  lat: number;
  lng: number;
}

const coord = (n: number) => n.toFixed(2);
const dayKey = (city: string, date: string) => `${city}|${date}`;

async function fetchDaily(url: string, params: Record<string, string>, ttl: number): Promise<DailySeries | null> {
  const query = new URLSearchParams({ ...params, timezone: "auto" });
  const key = `${PREFIX}${url.includes("archive") ? "a" : "f"}:${query.toString()}`;
  const redis = getRedis();
  if (redis) {
    const hit = await redis.get<DailySeries>(key).catch(() => null);
    if (hit) return hit;
  }
  try {
    const res = await fetch(`${url}?${query}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) {
      console.warn(`[weather] Open-Meteo answered ${res.status}`);
      return null;
    }
    const body = (await res.json()) as { daily?: DailySeries };
    if (!body.daily?.time?.length) return null;
    if (redis) await redis.set(key, body.daily, { ex: ttl }).catch(() => undefined);
    return body.daily;
  } catch (err) {
    console.warn("[weather] fetch failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

async function cityWeather(lat: number, lng: number, dates: string[], today: string): Promise<Map<string, DayWeather>> {
  const soon = dates.filter((d) => inForecastWindow(d, today));
  const later = dates.filter((d) => !inForecastWindow(d, today) && d > today);
  const location = { latitude: coord(lat), longitude: coord(lng) };
  const range = typicalRange(later, today);

  const [forecast, history] = await Promise.all([
    soon.length
      ? fetchDaily(
          FORECAST_URL,
          { ...location, daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code", forecast_days: String(FORECAST_DAYS) },
          FORECAST_TTL_S,
        )
      : null,
    range
      ? fetchDaily(
          ARCHIVE_URL,
          { ...location, daily: "temperature_2m_max,temperature_2m_min,precipitation_sum", start_date: range.start, end_date: range.end },
          TYPICAL_TTL_S,
        )
      : null,
  ]);

  const out = new Map<string, DayWeather>();
  if (forecast) {
    const byDate = forecastFor(forecast);
    for (const d of soon) {
      const w = byDate.get(d);
      if (w) out.set(d, w);
    }
  }
  if (history) for (const [d, w] of typicalFor(later, history)) out.set(d, w);
  return out;
}

/** Weather notes keyed by `city|date`, one city at a time in parallel. */
export async function weatherNotes(days: CityDay[], today: string = todayIso()): Promise<Map<string, string>> {
  const byCity = new Map<string, { lat: number; lng: number; dates: string[] }>();
  for (const d of days) {
    const entry = byCity.get(d.city) ?? { lat: d.lat, lng: d.lng, dates: [] };
    entry.dates.push(d.date);
    byCity.set(d.city, entry);
  }
  const notes = new Map<string, string>();
  await Promise.all(
    [...byCity].map(async ([city, { lat, lng, dates }]) => {
      const weather = await cityWeather(lat, lng, dates, today);
      for (const [date, w] of weather) notes.set(dayKey(city, date), weatherNote(w));
    }),
  );
  return notes;
}

/**
 * Typical (or forecast, when close) weather over some dates at one point,
 * averaged: the destination step of a group trip (phase 5.6). Null when
 * Open-Meteo has nothing, so callers score it as neutral.
 */
export async function averageWeather(
  lat: number,
  lng: number,
  dates: string[],
  today: string = todayIso(),
): Promise<{ highC: number; rain: number } | null> {
  const weather = [...(await cityWeather(lat, lng, dates, today)).values()];
  if (weather.length === 0) return null;
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return { highC: mean(weather.map((w) => w.highC)), rain: mean(weather.map((w) => w.rain)) };
}

/** City map points: the average of each city's places. */
export function cityPoints(places: { city: string; lat: number; lng: number }[]): Map<string, { lat: number; lng: number }> {
  const sums = new Map<string, { lat: number; lng: number; n: number }>();
  for (const p of places) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    const s = sums.get(p.city) ?? { lat: 0, lng: 0, n: 0 };
    s.lat += p.lat;
    s.lng += p.lng;
    s.n++;
    sums.set(p.city, s);
  }
  return new Map([...sums].map(([city, s]) => [city, { lat: s.lat / s.n, lng: s.lng / s.n }]));
}

/** The days of a trip that have a map point, ready for weatherNotes. */
export function cityDays(
  days: { city: string; date: string }[],
  points: Map<string, { lat: number; lng: number }>,
): CityDay[] {
  return days.flatMap((d) => {
    const p = points.get(d.city);
    return p ? [{ city: d.city, date: d.date, ...p }] : [];
  });
}

/** Copies notes onto itinerary days (matched by city and date). */
export function withWeather(itinerary: Itinerary, notes: Map<string, string>): Itinerary {
  return itinerary.map((day) => {
    const note = notes.get(dayKey(day.city, day.date));
    return note ? { ...day, weather_note: note } : day;
  });
}
