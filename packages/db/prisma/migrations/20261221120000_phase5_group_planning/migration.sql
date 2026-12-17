-- Phase 5: planning together.
--
-- trip_member_preferences: each person's own sliders, blended for planning.
-- activity_votes: thumbs up or down on places (by name, so they survive regenerating).
-- day_comments: comments on a trip day (by day number).
-- Additive only. Every trip member may vote, comment and set their own sliders.
-- Through Supabase's API, RLS lets members read and write only their own rows;
-- the web server uses Prisma and checks the same rules in code.

-- CreateTable
CREATE TABLE "trip_member_preferences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "prefs" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "trip_member_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "placeName" VARCHAR(200) NOT NULL,
    "value" SMALLINT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "activity_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "day_comments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "day_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trip_member_preferences_tripId_userId_key" ON "trip_member_preferences"("tripId", "userId");

-- CreateIndex
CREATE INDEX "activity_votes_tripId_idx" ON "activity_votes"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "activity_votes_tripId_userId_placeName_key" ON "activity_votes"("tripId", "userId", "placeName");

-- CreateIndex
CREATE INDEX "day_comments_tripId_dayNumber_createdAt_idx" ON "day_comments"("tripId", "dayNumber", "createdAt");

-- AddForeignKey
ALTER TABLE "trip_member_preferences" ADD CONSTRAINT "trip_member_preferences_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_member_preferences" ADD CONSTRAINT "trip_member_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_votes" ADD CONSTRAINT "activity_votes_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_votes" ADD CONSTRAINT "activity_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "day_comments" ADD CONSTRAINT "day_comments_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "day_comments" ADD CONSTRAINT "day_comments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Checks ----------------------------------------------------------------------
ALTER TABLE "activity_votes" ADD CONSTRAINT "activity_votes_value_check" CHECK ("value" IN (-1, 1));
ALTER TABLE "day_comments" ADD CONSTRAINT "day_comments_body_check" CHECK (char_length("body") BETWEEN 1 AND 2000);
ALTER TABLE "day_comments" ADD CONSTRAINT "day_comments_dayNumber_check" CHECK ("dayNumber" > 0);

-- RLS ------------------------------------------------------------------------
ALTER TABLE "trip_member_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "activity_votes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "day_comments" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read" ON "trip_member_preferences"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own" ON "trip_member_preferences"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL)
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);

CREATE POLICY "members read" ON "activity_votes"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own" ON "activity_votes"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL)
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);

CREATE POLICY "members read" ON "day_comments"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "members write own" ON "day_comments"
  FOR INSERT TO authenticated
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "author or owner deletes" ON "day_comments"
  FOR DELETE TO authenticated
  USING ("userId" = (SELECT auth.uid()) OR private.trip_role("tripId") = 'owner');
