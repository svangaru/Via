-- Phase 5.6: group trip planning ("when are we all free" before "where").
--
-- trips: group fields (null groupStage = an ordinary trip). While a group is
--   gathering dates the trip's dates are placeholders; datesPickedAt says when
--   the organizer chose real ones.
-- users.homeAirport: for Find flights and per-person flight estimates.
-- trip_availability: the days each member is free (one row per range).
-- trip_member_flights: each member's own arrival and departure.
-- group_votes: one vote per person per topic (destination country, route option).
-- trip_activity: the group page's feed.
-- day_comments: day 0 holds comments on the group page itself.
-- Additive only. Through Supabase's API, RLS lets members read the group's rows
-- and write only their own; the web server uses Prisma and checks in code.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "homeAirport" VARCHAR(8);

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "datesDeadline" DATE,
ADD COLUMN     "datesPickedAt" TIMESTAMPTZ(6),
ADD COLUMN     "destinationClosesAt" TIMESTAMPTZ(6),
ADD COLUMN     "groupStage" VARCHAR(12),
ADD COLUMN     "maxDays" SMALLINT,
ADD COLUMN     "minDays" SMALLINT,
ADD COLUMN     "routeClosesAt" TIMESTAMPTZ(6),
ADD COLUMN     "shortlist" CHAR(2)[] DEFAULT ARRAY[]::CHAR(2)[],
ADD COLUMN     "windowEnd" DATE,
ADD COLUMN     "windowStart" DATE;

-- CreateTable
CREATE TABLE "trip_availability" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_member_flights" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "arrivalAirport" VARCHAR(8),
    "arrivalTime" VARCHAR(20),
    "arrivalFlight" VARCHAR(16),
    "departureTime" VARCHAR(20),
    "departureFlight" VARCHAR(16),
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trip_member_flights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "topic" VARCHAR(16) NOT NULL,
    "choice" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "group_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_activity" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "detail" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_activity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_availability_tripId_userId_idx" ON "trip_availability"("tripId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "trip_member_flights_tripId_userId_key" ON "trip_member_flights"("tripId", "userId");

-- CreateIndex
CREATE INDEX "group_votes_tripId_topic_idx" ON "group_votes"("tripId", "topic");

-- CreateIndex
CREATE UNIQUE INDEX "group_votes_tripId_userId_topic_key" ON "group_votes"("tripId", "userId", "topic");

-- CreateIndex
CREATE INDEX "trip_activity_tripId_createdAt_idx" ON "trip_activity"("tripId", "createdAt");

-- AddForeignKey
ALTER TABLE "trip_availability" ADD CONSTRAINT "trip_availability_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_availability" ADD CONSTRAINT "trip_availability_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_member_flights" ADD CONSTRAINT "trip_member_flights_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_member_flights" ADD CONSTRAINT "trip_member_flights_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_votes" ADD CONSTRAINT "group_votes_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_votes" ADD CONSTRAINT "group_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_activity" ADD CONSTRAINT "trip_activity_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_activity" ADD CONSTRAINT "trip_activity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Checks ----------------------------------------------------------------------
ALTER TABLE "trips" ADD CONSTRAINT "trips_groupStage_check" CHECK ("groupStage" IS NULL OR "groupStage" IN ('dates', 'destination', 'preferences', 'plan'));
ALTER TABLE "trips" ADD CONSTRAINT "trips_group_days_check" CHECK ("minDays" IS NULL OR ("minDays" >= 2 AND "maxDays" >= "minDays" AND "maxDays" <= 30));
ALTER TABLE "trips" ADD CONSTRAINT "trips_group_window_check" CHECK ("windowStart" IS NULL OR "windowEnd" >= "windowStart");
ALTER TABLE "trip_availability" ADD CONSTRAINT "trip_availability_range_check" CHECK ("endDate" >= "startDate");
ALTER TABLE "trip_member_flights" ADD CONSTRAINT "trip_member_flights_times_check" CHECK (
  ("arrivalTime" IS NULL OR "arrivalTime" IN ('Morning', 'Afternoon', 'Evening', 'Late night')) AND
  ("departureTime" IS NULL OR "departureTime" IN ('Morning', 'Afternoon', 'Evening', 'Late night'))
);
ALTER TABLE "group_votes" ADD CONSTRAINT "group_votes_topic_check" CHECK ("topic" IN ('destination', 'route'));
ALTER TABLE "trip_activity" ADD CONSTRAINT "trip_activity_kind_check" CHECK ("kind" IN (
  'created', 'joined', 'dates_added', 'deadline_set', 'dates_picked', 'voted', 'destination_picked',
  'stage', 'flights_added', 'sliders_set', 'routes_ready', 'route_picked'
));
ALTER TABLE "day_comments" DROP CONSTRAINT "day_comments_dayNumber_check";
ALTER TABLE "day_comments" ADD CONSTRAINT "day_comments_dayNumber_check" CHECK ("dayNumber" >= 0);

-- RLS ------------------------------------------------------------------------
ALTER TABLE "trip_availability" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trip_member_flights" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "group_votes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trip_activity" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read" ON "trip_availability"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own" ON "trip_availability"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL)
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);

CREATE POLICY "members read" ON "trip_member_flights"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own" ON "trip_member_flights"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL)
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);

CREATE POLICY "members read" ON "group_votes"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own" ON "group_votes"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL)
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);

-- The feed is written by the server only.
CREATE POLICY "members read" ON "trip_activity"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
