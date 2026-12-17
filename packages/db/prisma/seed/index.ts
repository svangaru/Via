import { PrismaClient } from "@prisma/client";
import { countrySeeds } from "./countries/index";
import type { CountrySeed } from "./lib/types";
import { enrichExperience, timezoneFor, COUNTRY_TIMEZONES } from "./lib/enrich";
import { EXTRA_EXPERIENCES } from "./lib/details";
import { MORE_EXPERIENCES } from "./countries/more";

const prisma = new PrismaClient();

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

  // Upsert experiences by (country, name) so their ids stay stable across
  // re-seeds: saved itinerary days link to them by id.
  const experiences = [
    ...seed.experiences,
    ...(EXTRA_EXPERIENCES[seed.code] ?? []),
    ...(MORE_EXPERIENCES[seed.code] ?? []),
  ];
  const existing = await prisma.countryExperience.findMany({
    where: { countryId: country.id },
    select: { id: true, name: true },
  });
  const idByName = new Map(existing.map((e) => [e.name, e.id]));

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
    const id = idByName.get(e.name);
    const row = id
      ? await prisma.countryExperience.update({
          where: { id_countryId: { id, countryId: country.id } },
          data,
          select: { id: true },
        })
      : await prisma.countryExperience.create({
          data: { ...data, countryId: country.id },
          select: { id: true },
        });

    await prisma.experienceTag.deleteMany({ where: { experienceId: row.id } });
    if (x.tags.length) {
      await prisma.experienceTag.createMany({
        data: x.tags.map((slug) => ({ experienceId: row.id, countryId: country.id, tagId: tagIds.get(slug)! })),
      });
    }
  }

  // Drop experiences that are no longer in the seed.
  const keep = new Set(experiences.map((e) => e.name));
  const stale = existing.filter((e) => !keep.has(e.name)).map((e) => e.id);
  if (stale.length) {
    await prisma.countryExperience.deleteMany({ where: { countryId: country.id, id: { in: stale } } });
  }

  // Sample events are replaced wholesale (itinerary links cascade).
  await prisma.liveEvent.deleteMany({ where: { countryId: country.id, source: { in: (seed.events ?? []).map((ev) => ev.source) } } });
  for (const ev of seed.events ?? []) {
    await prisma.liveEvent.create({
      data: {
        countryId: country.id,
        name: ev.name,
        city: ev.city,
        category: ev.category ?? "event",
        startDate: new Date(ev.start),
        endDate: new Date(ev.end),
        description: ev.desc,
        estimatedCostUsd: ev.cost,
        source: ev.source,
        timezone: timezoneFor(seed.code, ev.city),
      },
    });
  }

  console.log(
    `✓ ${seed.name} (${seed.code}): ${experiences.length} experiences, ${seed.events?.length ?? 0} events`,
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
  for (const seed of countrySeeds) {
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
