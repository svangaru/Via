-- Phase 2: richer experience data, vibe tags, booking details, time zones,
-- and 0–10 preference sliders. See docs/build-plan.md (Phase 2).

-- CreateEnum
CREATE TYPE "setting" AS ENUM ('indoor', 'outdoor', 'mixed');
-- CreateEnum
CREATE TYPE "price_level" AS ENUM ('budget', 'moderate', 'expensive', 'luxury');
-- CreateEnum
CREATE TYPE "group_fit" AS ENUM ('solo', 'couple', 'friends', 'family');
-- CreateEnum
CREATE TYPE "effort" AS ENUM ('easy', 'moderate', 'strenuous');
-- CreateEnum
CREATE TYPE "time_of_day" AS ENUM ('morning', 'afternoon', 'evening', 'night');
-- AlterTable
ALTER TABLE "countries" ADD COLUMN     "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC';
-- AlterTable
ALTER TABLE "country_experiences" ADD COLUMN     "bestMonths" SMALLINT[],
ADD COLUMN     "bestTimeOfDay" "time_of_day"[],
ADD COLUMN     "bookAheadDays" SMALLINT,
ADD COLUMN     "bookingNotes" TEXT,
ADD COLUMN     "bookingUrl" TEXT,
ADD COLUMN     "dietaryOptions" TEXT[],
ADD COLUMN     "effort" "effort",
ADD COLUMN     "googlePlaceId" VARCHAR(255),
ADD COLUMN     "groupFit" "group_fit"[],
ADD COLUMN     "kidFriendly" BOOLEAN,
ADD COLUMN     "priceLevel" "price_level",
ADD COLUMN     "requiresBooking" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "setting" "setting",
ADD COLUMN     "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
ADD COLUMN     "wheelchairAccessible" BOOLEAN;
-- AlterTable
ALTER TABLE "itinerary_days" ADD COLUMN     "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC';
-- AlterTable
ALTER TABLE "live_events" ADD COLUMN     "endsAt" TIMESTAMPTZ(6),
ADD COLUMN     "startsAt" TIMESTAMPTZ(6),
ADD COLUMN     "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC';
-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(50) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "experience_tags" (
    "experienceId" UUID NOT NULL,
    "countryId" UUID NOT NULL,
    "tagId" UUID NOT NULL,
    CONSTRAINT "experience_tags_pkey" PRIMARY KEY ("experienceId","tagId")
);
-- CreateIndex
CREATE UNIQUE INDEX "tags_slug_key" ON "tags"("slug");
-- CreateIndex
CREATE INDEX "experience_tags_tagId_idx" ON "experience_tags"("tagId");
-- CreateIndex
CREATE INDEX "experience_tags_experienceId_countryId_idx" ON "experience_tags"("experienceId", "countryId");
-- AddForeignKey
ALTER TABLE "experience_tags" ADD CONSTRAINT "experience_tags_experienceId_countryId_fkey" FOREIGN KEY ("experienceId", "countryId") REFERENCES "country_experiences"("id", "countryId") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "experience_tags" ADD CONSTRAINT "experience_tags_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Sliders: 0–100 → 0–10 (rounded), smallint, default 5, range check.
-- Convert values first so the CHECK constraints hold.
UPDATE "trip_preferences" SET
  "prefFood" = LEAST(10, GREATEST(0, ROUND("prefFood" / 10.0))),
  "prefNature" = LEAST(10, GREATEST(0, ROUND("prefNature" / 10.0))),
  "prefCity" = LEAST(10, GREATEST(0, ROUND("prefCity" / 10.0))),
  "prefMusic" = LEAST(10, GREATEST(0, ROUND("prefMusic" / 10.0))),
  "prefBeach" = LEAST(10, GREATEST(0, ROUND("prefBeach" / 10.0))),
  "prefCulture" = LEAST(10, GREATEST(0, ROUND("prefCulture" / 10.0))),
  "prefAdventure" = LEAST(10, GREATEST(0, ROUND("prefAdventure" / 10.0))),
  "prefNightlife" = LEAST(10, GREATEST(0, ROUND("prefNightlife" / 10.0))),
  "prefWellness" = LEAST(10, GREATEST(0, ROUND("prefWellness" / 10.0))),
  "prefWildlife" = LEAST(10, GREATEST(0, ROUND("prefWildlife" / 10.0))),
  "prefPhotography" = LEAST(10, GREATEST(0, ROUND("prefPhotography" / 10.0))),
  "prefMinimizeCost" = LEAST(10, GREATEST(0, ROUND("prefMinimizeCost" / 10.0))),
  "prefMinimizeFlights" = LEAST(10, GREATEST(0, ROUND("prefMinimizeFlights" / 10.0))),
  "prefMaximizeLocal" = LEAST(10, GREATEST(0, ROUND("prefMaximizeLocal" / 10.0))),
  "prefPace" = LEAST(10, GREATEST(0, ROUND("prefPace" / 10.0)));

-- AlterTable
ALTER TABLE "trip_preferences" ALTER COLUMN "prefFood" SET DEFAULT 5,
ALTER COLUMN "prefFood" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefNature" SET DEFAULT 5,
ALTER COLUMN "prefNature" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefCity" SET DEFAULT 5,
ALTER COLUMN "prefCity" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefMusic" SET DEFAULT 5,
ALTER COLUMN "prefMusic" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefBeach" SET DEFAULT 5,
ALTER COLUMN "prefBeach" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefCulture" SET DEFAULT 5,
ALTER COLUMN "prefCulture" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefAdventure" SET DEFAULT 5,
ALTER COLUMN "prefAdventure" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefNightlife" SET DEFAULT 5,
ALTER COLUMN "prefNightlife" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefWellness" SET DEFAULT 5,
ALTER COLUMN "prefWellness" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefWildlife" SET DEFAULT 5,
ALTER COLUMN "prefWildlife" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefPhotography" SET DEFAULT 5,
ALTER COLUMN "prefPhotography" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefMinimizeCost" SET DEFAULT 5,
ALTER COLUMN "prefMinimizeCost" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefMinimizeFlights" SET DEFAULT 5,
ALTER COLUMN "prefMinimizeFlights" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefMaximizeLocal" SET DEFAULT 5,
ALTER COLUMN "prefMaximizeLocal" SET DATA TYPE SMALLINT,
ALTER COLUMN "prefPace" SET DEFAULT 5,
ALTER COLUMN "prefPace" SET DATA TYPE SMALLINT;

ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefFood_range" CHECK ("prefFood" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefNature_range" CHECK ("prefNature" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefCity_range" CHECK ("prefCity" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefMusic_range" CHECK ("prefMusic" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefBeach_range" CHECK ("prefBeach" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefCulture_range" CHECK ("prefCulture" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefAdventure_range" CHECK ("prefAdventure" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefNightlife_range" CHECK ("prefNightlife" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefWellness_range" CHECK ("prefWellness" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefWildlife_range" CHECK ("prefWildlife" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefPhotography_range" CHECK ("prefPhotography" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefMinimizeCost_range" CHECK ("prefMinimizeCost" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefMinimizeFlights_range" CHECK ("prefMinimizeFlights" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefMaximizeLocal_range" CHECK ("prefMaximizeLocal" BETWEEN 0 AND 10);
ALTER TABLE "trip_preferences" ADD CONSTRAINT "trip_preferences_prefPace_range" CHECK ("prefPace" BETWEEN 0 AND 10);

-- ---------------------------------------------------------------------------
-- Time zones: each country's default IANA zone. Cities and places in other
-- zones (e.g. US west coast) get their own value from the seed. Existing
-- itinerary days take their country's zone.
UPDATE "countries" SET "timezone" = v.tz FROM (VALUES
  ('IT', 'Europe/Rome'),
  ('FR', 'Europe/Paris'),
  ('ES', 'Europe/Madrid'),
  ('PT', 'Europe/Lisbon'),
  ('GR', 'Europe/Athens'),
  ('TR', 'Europe/Istanbul'),
  ('JP', 'Asia/Tokyo'),
  ('TH', 'Asia/Bangkok'),
  ('US', 'America/New_York'),
  ('MX', 'America/Mexico_City')
) AS v(code, tz) WHERE "countries"."code" = v.code;

UPDATE "itinerary_days" d SET "timezone" = c."timezone"
FROM "countries" c WHERE c."code" = d."countryCode";

UPDATE "live_events" e SET "timezone" = c."timezone"
FROM "countries" c WHERE c."id" = e."countryId";

UPDATE "country_experiences" x SET "timezone" = c."timezone"
FROM "countries" c WHERE c."id" = x."countryId";

-- ---------------------------------------------------------------------------
-- Vibe tags (reference data).
INSERT INTO "tags" ("slug", "label") VALUES
  ('romantic', 'Romantic'),
  ('hidden-gem', 'Hidden gem'),
  ('iconic', 'Iconic'),
  ('photogenic', 'Photogenic'),
  ('local-favorite', 'Local favorite')
ON CONFLICT ("slug") DO NOTHING;

-- ---------------------------------------------------------------------------
-- Row Level Security: tags are public reference data, like countries and
-- experiences. Writes go through the table owner (Prisma) only.
ALTER TABLE "tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "experience_tags" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reference data is public" ON "tags"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "reference data is public" ON "experience_tags"
  FOR SELECT TO anon, authenticated USING (true);
