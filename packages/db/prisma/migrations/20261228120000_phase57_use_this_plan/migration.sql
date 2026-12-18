-- Phase 5.7 (Dec 18, 2026): use this plan, instant plans, deleted trips.
-- Additive only: three nullable columns, three new tables, one trigger.
--
-- The active plan is the trip's current version (itineraries."isActive")
-- while trips.status = 'confirmed'; confirmedAt/confirmedBy say who and when.
-- itineraries."writingSince" marks a planner draft Claude is still writing.
-- deleted_trips keeps only what tells former members a trip was deleted:
-- invite tokens as SHA-256 hashes, never the tokens.

-- AlterTable
ALTER TABLE "itineraries" ADD COLUMN     "writingSince" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "confirmedAt" TIMESTAMPTZ(6),
ADD COLUMN     "confirmedBy" UUID;

-- CreateTable
CREATE TABLE "plan_confirmations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itineraryId" UUID,
    "optionId" UUID,
    "variant" VARCHAR(16),
    "action" VARCHAR(8) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_departures" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "reason" VARCHAR(8) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_departures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deleted_trips" (
    "id" UUID NOT NULL,
    "tripName" VARCHAR(200) NOT NULL,
    "organizerFirstName" VARCHAR(100) NOT NULL,
    "deletedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "memberIds" UUID[],
    "inviteTokenHashes" CHAR(64)[] DEFAULT ARRAY[]::CHAR(64)[],

    CONSTRAINT "deleted_trips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plan_confirmations_tripId_createdAt_idx" ON "plan_confirmations"("tripId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "trip_departures_tripId_userId_key" ON "trip_departures"("tripId", "userId");

-- AddForeignKey
ALTER TABLE "plan_confirmations" ADD CONSTRAINT "plan_confirmations_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_confirmations" ADD CONSTRAINT "plan_confirmations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_departures" ADD CONSTRAINT "trip_departures_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_departures" ADD CONSTRAINT "trip_departures_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "plan_confirmations" ADD CONSTRAINT "plan_confirmations_action_check" CHECK ("action" IN ('confirm', 'undo', 'switch'));
ALTER TABLE "trip_departures" ADD CONSTRAINT "trip_departures_reason_check" CHECK ("reason" IN ('removed', 'left'));

-- Invite links of deleted trips are looked up by token hash.
CREATE INDEX "deleted_trips_inviteTokenHashes_idx" ON "deleted_trips" USING GIN ("inviteTokenHashes");

-- RLS on every table. The server reads and writes these through Prisma
-- (bypasses RLS); no client access, so no policies.
ALTER TABLE "plan_confirmations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trip_departures" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "deleted_trips" ENABLE ROW LEVEL SECURITY;

-- Live updates: tell open pages when a trip is deleted (a solo trip has no
-- trip_collaborators rows whose cascade delete would broadcast).
CREATE TRIGGER via_live_trips_deleted AFTER DELETE ON "trips"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
