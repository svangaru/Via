-- Phase 4.5: pick one of three plans.
--
-- itinerary_options holds each plan shown to a traveler (up to three per
-- request), which was picked, how long it took and where the cards sat.
-- Additive only: nothing existing changes.

-- CreateTable
CREATE TABLE "itinerary_options" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "variant" VARCHAR(16) NOT NULL,
    "settings" JSONB NOT NULL,
    "signature" TEXT NOT NULL,
    "plan" JSONB NOT NULL,
    "shownPosition" SMALLINT NOT NULL,
    "chosen" BOOLEAN NOT NULL DEFAULT false,
    "dismissed" BOOLEAN NOT NULL DEFAULT false,
    "timeToChooseMs" INTEGER,
    "itineraryId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(6),

    CONSTRAINT "itinerary_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "itinerary_options_tripId_createdAt_idx" ON "itinerary_options"("tripId", "createdAt");

-- CreateIndex
CREATE INDEX "itinerary_options_requestId_idx" ON "itinerary_options"("requestId");

-- AddForeignKey
ALTER TABLE "itinerary_options" ADD CONSTRAINT "itinerary_options_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_options" ADD CONSTRAINT "itinerary_options_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itinerary_options" ADD CONSTRAINT "itinerary_options_itineraryId_fkey" FOREIGN KEY ("itineraryId") REFERENCES "itineraries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RLS ------------------------------------------------------------------------
-- Trip members can read the options shown for their trip; only the server writes.
ALTER TABLE "itinerary_options" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read" ON "itinerary_options"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);

-- Pairwise comparisons for phase 9 ---------------------------------------------
-- Each pick is two comparisons: the chosen plan beat each plan shown beside it.
-- security_invoker: through Supabase's API the table's RLS applies.

CREATE VIEW "itinerary_option_comparisons" WITH (security_invoker = true) AS
SELECT
  w."requestId",
  w."tripId",
  w."userId",
  w."id"            AS "winnerId",
  l."id"            AS "loserId",
  w."variant"       AS "winnerVariant",
  l."variant"       AS "loserVariant",
  w."shownPosition" AS "winnerPosition",
  l."shownPosition" AS "loserPosition",
  w."decidedAt"
FROM "itinerary_options" w
JOIN "itinerary_options" l
  ON l."requestId" = w."requestId" AND l."id" <> w."id"
WHERE w."chosen" AND NOT l."chosen";

GRANT SELECT ON "itinerary_option_comparisons" TO authenticated;
