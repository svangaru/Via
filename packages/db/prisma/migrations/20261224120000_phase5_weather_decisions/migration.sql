-- Phase 5 (Dec 18, 2026): answers to weather swaps on group trips.
-- Additive only: one new table. "keep" hides a suggestion for everyone on the
-- trip; both answers appear in the group's activity feed.

-- CreateTable
CREATE TABLE "weather_swap_decisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itineraryId" UUID,
    "dayNumber" INTEGER NOT NULL,
    "slot" VARCHAR(10) NOT NULL,
    "fromPlace" VARCHAR(200) NOT NULL,
    "toPlace" VARCHAR(200) NOT NULL,
    "decision" VARCHAR(8) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weather_swap_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weather_swap_decisions_tripId_createdAt_idx" ON "weather_swap_decisions"("tripId", "createdAt");

-- AddForeignKey
ALTER TABLE "weather_swap_decisions" ADD CONSTRAINT "weather_swap_decisions_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weather_swap_decisions" ADD CONSTRAINT "weather_swap_decisions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "weather_swap_decisions" ADD CONSTRAINT "weather_swap_decisions_decision_check" CHECK ("decision" IN ('accept', 'keep'));
ALTER TABLE "weather_swap_decisions" ADD CONSTRAINT "weather_swap_decisions_slot_check" CHECK ("slot" IN ('morning', 'afternoon', 'evening'));
ALTER TABLE "weather_swap_decisions" ADD CONSTRAINT "weather_swap_decisions_dayNumber_check" CHECK ("dayNumber" > 0);

-- RLS: members read; only the server (Prisma) writes.
ALTER TABLE "weather_swap_decisions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON "weather_swap_decisions"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
