-- Phase 5.5: flexible plans (change one slot, backups, missed it, re-plan the rest of today).

-- AlterTable
ALTER TABLE "itineraries" ADD COLUMN     "changeNote" VARCHAR(200);
-- AlterTable
ALTER TABLE "itinerary_days" ADD COLUMN     "alternates" JSONB;
-- CreateTable
CREATE TABLE "plan_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itineraryId" UUID,
    "dayNumber" INTEGER NOT NULL,
    "slot" VARCHAR(10),
    "kind" VARCHAR(20) NOT NULL,
    "reason" VARCHAR(20) NOT NULL,
    "oldPlace" VARCHAR(200),
    "newPlace" VARCHAR(200),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "plan_changes_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "plan_changes_tripId_createdAt_idx" ON "plan_changes"("tripId", "createdAt");
-- CreateIndex
CREATE INDEX "plan_changes_userId_createdAt_idx" ON "plan_changes"("userId", "createdAt");
-- AddForeignKey
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Checks
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_kind_check" CHECK ("kind" IN ('swap', 'slot_redo', 'skip', 'move', 'replan', 'weather_swap'));
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_reason_check" CHECK ("reason" IN ('didnt_want', 'missed', 'running_late', 'weather', 'other'));
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_slot_check" CHECK ("slot" IS NULL OR "slot" IN ('morning', 'afternoon', 'evening'));
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_dayNumber_check" CHECK ("dayNumber" > 0);

-- Row Level Security: trip members read the change log; only the server (table owner) writes it.
ALTER TABLE "plan_changes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON "plan_changes"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
