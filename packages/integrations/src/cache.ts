import { createHash } from "node:crypto";
import { loadCountryExperiences, loadEvents } from "@via/db/grounding";
import type { Itinerary } from "@via/core/itinerary/schema";
import type { ExperienceContext, EventContext } from "@via/core/types";
import { getRedis } from "./redis";

/**
 * Redis caches. Both are optional: with Redis down or unset everything reads
 * straight from Postgres / calls Claude, just slower or dearer.
 *
 *  - Country catalogs (`via:ctx:v2:{CC}`): the curated places for a country.
 *    Sliding 1-hour TTL, rebuilt from the DB once a copy is 6 hours old, so a
 *    reseed shows up within 6 hours (or flush `via:ctx:*` to see it at once).
 *    Events are not cached: they depend on the dates and the query is small.
 *  - Itineraries (`via:itin:v1:{sha256}`): a written itinerary keyed by the
 *    model and the exact prompt it was written from, kept 7 days. Identical
 *    inputs (same places, plan, trip and sliders) reuse it at no cost.
 */

// v2: rows carry `setting` (weather swaps).
const CTX_PREFIX = "via:ctx:v2:";
const CTX_TTL_S = 60 * 60;
const CTX_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const ITIN_PREFIX = "via:itin:v1:";
const ITIN_TTL_S = 7 * 24 * 60 * 60;

interface CachedCatalog {
  at: number;
  rows: ExperienceContext[];
}

async function countryCatalog(code: string): Promise<ExperienceContext[]> {
  const redis = getRedis();
  const key = CTX_PREFIX + code;
  if (redis) {
    try {
      const hit = await redis.get<CachedCatalog>(key);
      if (hit && Date.now() - hit.at < CTX_MAX_AGE_MS) {
        void redis.expire(key, CTX_TTL_S).catch(() => undefined);
        return hit.rows;
      }
    } catch (err) {
      console.warn("[cache] catalog read failed:", err instanceof Error ? err.message : err);
    }
  }
  const rows = await loadCountryExperiences(code);
  if (redis && rows.length) {
    const value: CachedCatalog = { at: Date.now(), rows };
    await redis.set(key, value, { ex: CTX_TTL_S }).catch(() => undefined);
  }
  return rows;
}

/** Same result as assembleGroundingContext, with catalogs from the cache. */
export async function cachedGroundingContext(
  countryCodes: string[],
  startDate: string,
  endDate: string,
): Promise<{ experiences: ExperienceContext[]; events: EventContext[] }> {
  const [perCountry, events] = await Promise.all([
    Promise.all(countryCodes.map(countryCatalog)),
    loadEvents(countryCodes, startDate, endDate),
  ]);
  return { experiences: perCountry.flat(), events };
}

export function itineraryCacheKey(model: string, promptParts: readonly string[]): string {
  const h = createHash("sha256");
  h.update(model);
  for (const p of promptParts) h.update("\u0000").update(p);
  return ITIN_PREFIX + h.digest("hex");
}

export async function getCachedItinerary(key: string): Promise<Itinerary | null> {
  const redis = getRedis();
  if (!redis) return null;
  try {
    return (await redis.get<Itinerary>(key)) ?? null;
  } catch {
    return null;
  }
}

export async function setCachedItinerary(key: string, itinerary: Itinerary): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.set(key, itinerary, { ex: ITIN_TTL_S }).catch(() => undefined);
}
