-- Phase 3: cost guardrails, per-user audit trail, and trip-mode groundwork.
-- See docs/build-plan.md (Phase 3 and Phase 10).
--
-- 1. trip_mode enum; trips.tripMode; trip_mode_answers (per user); modes on experiences
-- 2. api_usage: one row per paid API call, cost in micro-dollars
-- 3. generation_logs becomes the per-generation audit row (source, status, cache tokens, cost)
-- 4. itineraries.generationSource: what produced each trip
-- 5. RLS for the new tables; backfills; per-user usage views

-- CreateEnum
CREATE TYPE "trip_mode" AS ENUM ('default', 'relaxing', 'cultural', 'romantic', 'photography', 'skiing', 'mountaineering', 'camping', 'golf');

-- AlterTable
ALTER TABLE "country_experiences" ADD COLUMN     "modes" "trip_mode"[] DEFAULT ARRAY[]::"trip_mode"[];

-- AlterTable
ALTER TABLE "generation_logs" ADD COLUMN     "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "costUsdMicros" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "itineraryId" UUID,
ADD COLUMN     "latencyMs" INTEGER,
ADD COLUMN     "model" VARCHAR(50),
ADD COLUMN     "source" VARCHAR(20) NOT NULL DEFAULT 'unknown',
ADD COLUMN     "status" VARCHAR(20) NOT NULL DEFAULT 'ok',
ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "itineraries" ADD COLUMN     "generationSource" VARCHAR(20) NOT NULL DEFAULT 'unknown';

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "tripMode" "trip_mode" NOT NULL DEFAULT 'default';

-- CreateTable
CREATE TABLE "api_usage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID,
    "tripId" UUID,
    "provider" VARCHAR(30) NOT NULL,
    "route" VARCHAR(30) NOT NULL,
    "model" VARCHAR(50),
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "costUsdMicros" BIGINT NOT NULL DEFAULT 0,
    "latencyMs" INTEGER,
    "status" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_mode_answers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "mode" "trip_mode" NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trip_mode_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "api_usage_userId_createdAt_idx" ON "api_usage"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "api_usage_createdAt_idx" ON "api_usage"("createdAt");

-- CreateIndex
CREATE INDEX "trip_mode_answers_userId_idx" ON "trip_mode_answers"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "trip_mode_answers_tripId_userId_mode_key" ON "trip_mode_answers"("tripId", "userId", "mode");

-- AddForeignKey
ALTER TABLE "api_usage" ADD CONSTRAINT "api_usage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_mode_answers" ADD CONSTRAINT "trip_mode_answers_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_mode_answers" ADD CONSTRAINT "trip_mode_answers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- RLS ------------------------------------------------------------------------
ALTER TABLE "api_usage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trip_mode_answers" ENABLE ROW LEVEL SECURITY;

-- Usage: each user reads their own; only the server writes.
CREATE POLICY "read own api usage" ON "api_usage"
  FOR SELECT TO authenticated USING ("userId" = (SELECT auth.uid()));

-- Mode answers: trip members read; owner and editors write their own answers.
CREATE POLICY "members read" ON "trip_mode_answers"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own answers" ON "trip_mode_answers"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IN ('owner', 'editor'))
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IN ('owner', 'editor'));

-- Backfills ------------------------------------------------------------------

-- Modes from what each place already says about itself (the seed keeps these
-- in step from now on; see packages/db/prisma/seed/lib/enrich.ts).
UPDATE "country_experiences" AS ce
SET "modes" = ARRAY(
  SELECT DISTINCT v.m::"trip_mode"
  FROM (VALUES
    (CASE WHEN ce."category" = 'photography' OR x.slugs && ARRAY['photogenic'] THEN 'photography' END),
    (CASE WHEN ce."category" IN ('beach', 'swimming', 'wellness', 'scenic') THEN 'relaxing' END),
    (CASE WHEN ce."category" IN ('cultural', 'spiritual', 'city', 'food', 'food_festival', 'music', 'concert', 'event') THEN 'cultural' END),
    (CASE WHEN x.slugs && ARRAY['romantic'] THEN 'romantic' END),
    (CASE WHEN ce."category" = 'skiing' THEN 'skiing' END)
  ) AS v(m)
  WHERE v.m IS NOT NULL
)
FROM (
  SELECT e."id", e."countryId",
         COALESCE(array_agg(t."slug"::text) FILTER (WHERE t."slug" IS NOT NULL), ARRAY[]::text[]) AS slugs
  FROM "country_experiences" e
  LEFT JOIN "experience_tags" et ON et."experienceId" = e."id" AND et."countryId" = e."countryId"
  LEFT JOIN "tags" t ON t."id" = et."tagId"
  GROUP BY e."id", e."countryId"
) AS x
WHERE x."id" = ce."id" AND x."countryId" = ce."countryId";

-- What produced past trips: only mock runs can be told apart after the fact.
UPDATE "itineraries" SET "generationSource" = 'mock' WHERE "modelVersion" = 'mock';
UPDATE "generation_logs" SET "source" = 'mock' WHERE "engine" = 'mock';

-- Per-user usage views -------------------------------------------------------
-- security_invoker: through Supabase's API each user sees only their own rows
-- (the tables' RLS applies). The server reads them with full access for the
-- admin page.

CREATE VIEW "user_usage_daily" WITH (security_invoker = true) AS
WITH g AS (
  SELECT "userId",
         ("createdAt" AT TIME ZONE 'UTC')::date AS day,
         count(*) FILTER (WHERE "kind" = 'full' AND "status" IN ('ok', 'fallback')) AS full_trips,
         count(*) FILTER (WHERE "kind" = 'day' AND "status" IN ('ok', 'fallback')) AS day_redos,
         count(*) FILTER (WHERE "status" = 'rate_limited') AS blocked,
         count(*) FILTER (WHERE "source" = 'cache') AS cache_hits,
         count(*) FILTER (WHERE "status" IN ('fallback', 'error')) AS failures
  FROM "generation_logs"
  GROUP BY 1, 2
), a AS (
  SELECT "userId",
         ("createdAt" AT TIME ZONE 'UTC')::date AS day,
         count(*) AS paid_calls,
         sum("inputTokens") AS input_tokens,
         sum("outputTokens") AS output_tokens,
         sum("cacheReadTokens") AS cache_read_tokens,
         sum("cacheWriteTokens") AS cache_write_tokens,
         sum("costUsdMicros") AS cost_usd_micros
  FROM "api_usage"
  WHERE "userId" IS NOT NULL
  GROUP BY 1, 2
)
SELECT COALESCE(g."userId", a."userId") AS "userId",
       COALESCE(g.day, a.day) AS day,
       COALESCE(g.full_trips, 0) AS full_trips,
       COALESCE(g.day_redos, 0) AS day_redos,
       COALESCE(g.blocked, 0) AS blocked,
       COALESCE(g.cache_hits, 0) AS cache_hits,
       COALESCE(g.failures, 0) AS failures,
       COALESCE(a.paid_calls, 0) AS paid_calls,
       COALESCE(a.input_tokens, 0) AS input_tokens,
       COALESCE(a.output_tokens, 0) AS output_tokens,
       COALESCE(a.cache_read_tokens, 0) AS cache_read_tokens,
       COALESCE(a.cache_write_tokens, 0) AS cache_write_tokens,
       COALESCE(a.cost_usd_micros, 0) AS cost_usd_micros
FROM g FULL JOIN a ON g."userId" = a."userId" AND g.day = a.day;

CREATE VIEW "user_usage_totals" WITH (security_invoker = true) AS
SELECT u."id" AS "userId",
       u."email",
       u."createdAt" AS joined_at,
       u."lastLogin" AS last_login,
       (SELECT count(*) FROM "trips" t WHERE t."createdBy" = u."id") AS trips,
       (SELECT count(*) FROM "itineraries" i JOIN "trips" t ON t."id" = i."tripId" WHERE t."createdBy" = u."id") AS itineraries,
       COALESCE(sum(d.full_trips), 0) AS full_trips,
       COALESCE(sum(d.day_redos), 0) AS day_redos,
       COALESCE(sum(d.blocked), 0) AS blocked,
       COALESCE(sum(d.cache_hits), 0) AS cache_hits,
       COALESCE(sum(d.failures), 0) AS failures,
       COALESCE(sum(d.paid_calls), 0) AS paid_calls,
       COALESCE(sum(d.input_tokens), 0) AS input_tokens,
       COALESCE(sum(d.output_tokens), 0) AS output_tokens,
       COALESCE(sum(d.cache_read_tokens), 0) AS cache_read_tokens,
       COALESCE(sum(d.cache_write_tokens), 0) AS cache_write_tokens,
       COALESCE(sum(d.cost_usd_micros), 0) AS cost_usd_micros,
       max(d.day) AS last_active_day
FROM "users" u
LEFT JOIN "user_usage_daily" d ON d."userId" = u."id"
GROUP BY u."id";

REVOKE ALL ON "user_usage_daily", "user_usage_totals" FROM anon;
GRANT SELECT ON "user_usage_daily", "user_usage_totals" TO authenticated;
