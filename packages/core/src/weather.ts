import { addDays, daysBetween } from "./dates";
import { HEAT_C, HEAT_PHRASE, RAIN_PHRASE } from "./weather-swap";

/**
 * Weather for itinerary days, from Open-Meteo (free, no key, CC BY 4.0: show
 * "Weather data by Open-Meteo.com" wherever it appears). Pure helpers only: the
 * fetching lives in `@via/integrations/weather`.
 *
 *  - Days within the forecast window get the forecast (refreshed daily by the
 *    weather cron job, so it sharpens as the trip gets close).
 *  - Later days get typical weather: the same dates (±3 days) over recent years.
 */

/** Open-Meteo forecasts 16 days, today included. */
export const FORECAST_DAYS = 16;
/** Years of history behind "typical" weather. */
export const TYPICAL_YEARS = 3;
/** Days either side of a date that count as "the same time of year". */
const TYPICAL_WINDOW = 3;
/** Rain chance (forecast) or share of rainy days (typical) worth a warning. */
export const RAIN_WARNING = 0.6;

export interface DayWeather {
  date: string;
  kind: "forecast" | "typical";
  highC: number;
  lowC: number;
  /** Forecast: chance of rain 0–1. Typical: share of past days with ≥ 1 mm. */
  rain: number;
  /** WMO weather code (forecast only). */
  code: number | null;
}

/** Open-Meteo `daily` block (arrays line up with `time`). */
export interface DailySeries {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum?: (number | null)[];
  precipitation_probability_max?: (number | null)[];
  weather_code?: (number | null)[];
}

/** Whether a date can be forecast today (today plus the next 15 days). */
export function inForecastWindow(date: string, today: string): boolean {
  const n = daysBetween(today, date);
  return n >= 1 && n <= FORECAST_DAYS;
}

/**
 * The history range to fetch for typical weather on `dates`: the same dates
 * over the last TYPICAL_YEARS years, padded by the window, ending before the
 * archive's few-day lag.
 */
export function typicalRange(
  dates: string[],
  today: string,
): { start: string; end: string } | null {
  if (!dates.length) return null;
  const sorted = [...dates].sort();
  const shift = (iso: string, years: number) =>
    `${Number(iso.slice(0, 4)) - years}${iso.slice(4)}`.replace("-02-29", "-02-28");
  const start = addDays(shift(sorted[0], TYPICAL_YEARS), -TYPICAL_WINDOW);
  let end = addDays(shift(sorted[sorted.length - 1], 1), TYPICAL_WINDOW);
  const latest = addDays(today, -7);
  if (end > latest) end = latest;
  return start <= end ? { start, end } : null;
}

/** Day of year 0–365 for an ISO date (leap years ignored, which is fine here). */
function dayOfYear(iso: string): number {
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  const before = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  return before[m - 1] + d - 1;
}

function circularGap(a: number, b: number): number {
  const g = Math.abs(a - b);
  return Math.min(g, 365 - g);
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Typical weather per date from a run of past daily values. */
export function typicalFor(dates: string[], history: DailySeries): Map<string, DayWeather> {
  const out = new Map<string, DayWeather>();
  for (const date of dates) {
    const target = dayOfYear(date);
    const highs: number[] = [];
    const lows: number[] = [];
    let rainy = 0;
    let counted = 0;
    history.time.forEach((t, i) => {
      if (circularGap(dayOfYear(t), target) > TYPICAL_WINDOW) return;
      const hi = history.temperature_2m_max[i];
      const lo = history.temperature_2m_min[i];
      if (hi == null || lo == null) return;
      highs.push(hi);
      lows.push(lo);
      counted++;
      if ((history.precipitation_sum?.[i] ?? 0) >= 1) rainy++;
    });
    if (!counted) continue;
    out.set(date, { date, kind: "typical", highC: mean(highs), lowC: mean(lows), rain: rainy / counted, code: null });
  }
  return out;
}

/** Forecast per date from Open-Meteo's forecast `daily` block. */
export function forecastFor(series: DailySeries): Map<string, DayWeather> {
  const out = new Map<string, DayWeather>();
  series.time.forEach((date, i) => {
    const hi = series.temperature_2m_max[i];
    const lo = series.temperature_2m_min[i];
    if (hi == null || lo == null) return;
    out.set(date, {
      date,
      kind: "forecast",
      highC: hi,
      lowC: lo,
      rain: (series.precipitation_probability_max?.[i] ?? 0) / 100,
      code: series.weather_code?.[i] ?? null,
    });
  });
  return out;
}

/** Plain words for a WMO weather code. */
export function describeCode(code: number | null): string | null {
  if (code == null) return null;
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return code === 61 || code === 80 ? "Light rain" : "Rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
  if (code >= 95) return "Thunderstorms";
  return null;
}

const f = (c: number) => Math.round((c * 9) / 5 + 32);
const temps = (w: DayWeather) =>
  `${Math.round(w.highC)}°/${Math.round(w.lowC)}°C (${f(w.highC)}°/${f(w.lowC)}°F)`;

/** One line for a day card, e.g. "Forecast: Light rain, 14°/6°C (57°/43°F), 70% chance of rain". */
export function weatherNote(w: DayWeather): string {
  if (w.kind === "forecast") {
    const words = describeCode(w.code);
    const parts = [`Forecast: ${words ? `${words}, ` : ""}${temps(w)}`];
    if (w.rain >= 0.2) parts.push(`${Math.round(w.rain * 100)}% chance of rain`);
    const note = parts.join(", ");
    // These phrases are read back by weatherAlert() to offer swaps.
    if (w.rain >= RAIN_WARNING) return `${note}. ${RAIN_PHRASE}`;
    if (w.highC >= HEAT_C) return `${note}. ${HEAT_PHRASE}`;
    return note;
  }
  const share = w.rain;
  const rain =
    share < 0.1 ? "rain is rare" : share < 0.25 ? "rain on about 1 day in 5" : share < 0.4 ? "rain on about 1 day in 3" : share < 0.6 ? "rain on about half the days" : "rain on most days";
  return `Usually ${temps(w)} this time of year, ${rain}`;
}
