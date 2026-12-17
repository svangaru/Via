import { randomUUID } from "node:crypto";
import { PrismaClient, type Prisma } from "@prisma/client";
import { countrySeeds } from "./countries/index";
import type { CountrySeed } from "./lib/types";
import { enrichExperience, timezoneFor, COUNTRY_TIMEZONES } from "./lib/enrich";
import { EXTRA_EXPERIENCES } from "./lib/details";
import { MORE_EXPERIENCES } from "./countries/more";
import { FESTIVALS } from "./lib/festivals";
import { upcomingOccurrences } from "@via/core/festivals";

// The direct connection when there is one: a long run of sequential queries
// over the pooler can stall on a dropped connection (Dec 17, 2026: hung 11 h).
/** Place updates in flight at once (well under the connection pool). */
const UPDATE_CONCURRENCY = 8;

/** SEED_EVENTS_ONLY=1 rewrites the festival calendar without touching places. */
const EVENTS_ONLY = Boolean(process.env.SEED_EVENTS_ONLY);

const prisma = new PrismaClient(
  process.env.DIRECT_URL ? { datasources: { db: { url: process.env.DIRECT_URL } } } : undefined,
);

/**
 * Seeds each country: upserts the master row, ensures a dedicated partition of
 * the LIST-partitioned country_experiences table exists, then upserts its
 * experiences (with Phase 2 details and tags, see lib/enrich.ts) and replaces
 * its sample live events. Idempotent and id-stable: safe to re-run.
 */
async function seedCountry(seed: CountrySeed, tagIds: Map<string, string>): Promise<void> {
  const country = await prisma.country.upsert({
    where: { code: seed.code },
    update: {
      name: seed.name,
      continent: seed.continent,
      region: seed.region,
      currency: seed.currency,
      languages: seed.languages,
      timezoneOffsets: seed.timezoneOffsets,
      avgCostPerDayUsd: seed.avgCostPerDayUsd,
      safetyIndex: seed.safetyIndex,
      visaOnArrival: seed.visaOnArrival,
      bestMonths: seed.bestMonths,
      timezone: COUNTRY_TIMEZONES[seed.code] ?? "UTC",
    },
    create: {
      code: seed.code,
      name: seed.name,
      continent: seed.continent,
      region: seed.region,
      currency: seed.currency,
      languages: seed.languages,
      timezoneOffsets: seed.timezoneOffsets,
      avgCostPerDayUsd: seed.avgCostPerDayUsd,
      safetyIndex: seed.safetyIndex,
      visaOnArrival: seed.visaOnArrival,
      bestMonths: seed.bestMonths,
      timezone: COUNTRY_TIMEZONES[seed.code] ?? "UTC",
    },
  });

  const partition = `country_experiences_${seed.code.toLowerCase()}`;
  const [{ exists }] = await prisma.$queryRawUnsafe<{ exists: boolean }[]>(
    `SELECT to_regclass('public."${partition}"') IS NOT NULL AS exists`,
  );
  if (!exists) {
    // First run for this country: clear any rows sitting in the DEFAULT
    // partition so attaching a dedicated partition can't collide with them.
    await prisma.countryExperience.deleteMany({ where: { countryId: country.id } });
    await prisma.$executeRawUnsafe(
      `CREATE TABLE "${partition}" PARTITION OF "country_experiences" FOR VALUES IN ('${country.id}')`,
    );
  }
  // Partitions are tables too, so Supabase's API would expose them; RLS with no
  // policy closes that. Reads go through country_experiences and its policies.
  await prisma.$executeRawUnsafe(`ALTER TABLE "${partition}" ENABLE ROW LEVEL SECURITY`);

  const placeCount = EVENTS_ONLY ? 0 : await seedPlaces(seed, country.id, tagIds);

  // The festival calendar owns every event except Ticketmaster's (Phase 4,
  // deferred): rewritten each run, for this year and next, from the date rules
  // (itinerary links to old rows cascade away).
  await prisma.liveEvent.deleteMany({
    where: { countryId: country.id, NOT: { source: { startsWith: "ticketmaster" } } },
  });
  const today = new Date().toISOString().slice(0, 10);
  const events = (FESTIVALS[seed.code] ?? []).flatMap((f) =>
    upcomingOccurrences(f.rule, today).map((o) => ({
      countryId: country.id,
      name: f.name,
      city: f.city,
      category: f.category,
      startDate: new Date(o.start),
      endDate: new Date(o.end),
      description: f.desc,
      estimatedCostUsd: f.cost,
      source: "festival-calendar",
      isVerified: f.confirmed !== false,
      timezone: timezoneFor(seed.code, f.city),
    })),
  );
  if (events.length) await prisma.liveEvent.createMany({ data: events });

  console.log(
    `✓ ${seed.name} (${seed.code}): ${EVENTS_ONLY ? "places skipped" : `${placeCount} experiences`}, ${events.length} festival dates`,
  );
}

async function main() {
  console.log(`🌍 Seeding ${countrySeeds.length} countries…`);
  const TAGS = [
    ["romantic", "Romantic"],
    ["hidden-gem", "Hidden gem"],
    ["iconic", "Iconic"],
    ["photogenic", "Photogenic"],
    ["local-favorite", "Local favorite"],
  ] as const;
  const tagIds = new Map<string, string>();
  for (const [slug, label] of TAGS) {
    const t = await prisma.tag.upsert({ where: { slug }, update: { label }, create: { slug, label } });
    tagIds.set(slug, t.id);
  }
  // SEED_COUNTRIES=FR,ES seeds only those countries (tags are always upserted).
  const only = process.env.SEED_COUNTRIES?.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
  for (const seed of countrySeeds.filter((c) => !only?.length || only.includes(c.code.toUpperCase()))) {
    await seedCountry(seed, tagIds);
  }
  console.log("🌍 Seed complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/** Upserts a country's places and their tags, and drops places no longer in the seed. */
async function seedPlaces(seed: CountrySeed, countryId: string, tagIds: Map<string, string>): Promise<number> {
  // Upsert experiences by (country, name) so their ids stay stable across
  // re-seeds: saved itinerary days link to them by id.
  const experiences = [
    ...seed.experiences,
    ...(EXTRA_EXPERIENCES[seed.code] ?? []),
    ...(MORE_EXPERIENCES[seed.code] ?? []),
  ];
  const existing = await prisma.countryExperience.findMany({
    where: { countryId },
    select: { id: true, name: true },
  });
  const idByName = new Map(existing.map((e) => [e.name, e.id]));

  // Bulk work per country: ~15 round trips instead of 3 per place (the old
  // one-by-one loop took many minutes and once hung on the pooler).
  const creates: Prisma.CountryExperienceCreateManyInput[] = [];
  const updates: { id: string; data: Prisma.CountryExperienceUpdateInput }[] = [];
  const tagRows: Prisma.ExperienceTagCreateManyInput[] = [];
  for (const e of experiences) {
    const x = enrichExperience(seed.code, e);
    const data = {
      category: e.category,
      name: e.name,
      description: e.desc,
      locationCity: e.city,
      locationLat: e.lat,
      locationLng: e.lng,
      avgCostUsd: e.cost,
      durationHours: e.hours,
      bestSeason: e.bestSeason ?? [],
      accessibility: e.accessibility ?? 7,
      popularityScore: e.pop,
      setting: x.setting,
      priceLevel: x.priceLevel,
      groupFit: x.groupFit,
      effort: x.effort,
      bestTimeOfDay: x.bestTimeOfDay,
      kidFriendly: x.kidFriendly,
      wheelchairAccessible: x.wheelchairAccessible,
      dietaryOptions: x.dietaryOptions,
      bestMonths: x.bestMonths,
      requiresBooking: x.requiresBooking,
      bookAheadDays: x.bookAheadDays,
      bookingUrl: x.bookingUrl,
      bookingNotes: x.bookingNotes,
      timezone: x.timezone,
      modes: x.modes,
    };
    // Existing places keep their ids: saved itinerary days link to them.
    const existingId = idByName.get(e.name);
    const id = existingId ?? randomUUID();
    if (existingId) updates.push({ id, data });
    else creates.push({ ...data, id, countryId });
    for (const slug of x.tags) tagRows.push({ experienceId: id, countryId, tagId: tagIds.get(slug)! });
  }

  if (creates.length) await prisma.countryExperience.createMany({ data: creates });
  for (let i = 0; i < updates.length; i += UPDATE_CONCURRENCY) {
    await Promise.all(
      updates.slice(i, i + UPDATE_CONCURRENCY).map((u) =>
        prisma.countryExperience.update({ where: { id_countryId: { id: u.id, countryId } }, data: u.data, select: { id: true } }),
      ),
    );
  }
  await prisma.$transaction([
    prisma.experienceTag.deleteMany({ where: { countryId } }),
    prisma.experienceTag.createMany({ data: tagRows }),
  ]);

  // Drop experiences that are no longer in the seed.
  const keep = new Set(experiences.map((e) => e.name));
  const stale = existing.filter((e) => !keep.has(e.name)).map((e) => e.id);
  if (stale.length) {
    await prisma.countryExperience.deleteMany({ where: { countryId, id: { in: stale } } });
  }
  return experiences.length;
}
