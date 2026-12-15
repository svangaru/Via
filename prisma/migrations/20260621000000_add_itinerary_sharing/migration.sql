-- Itinerary sharing: public read-only links via an unguessable token.
-- Column names are camelCase to match the Prisma schema (no @map on these fields).
ALTER TABLE "itineraries"
  ADD COLUMN "shareToken" VARCHAR(32),
  ADD COLUMN "isShared"   BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sharedAt"   TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "itineraries_shareToken_key" ON "itineraries"("shareToken");

-- CreateIndex
CREATE INDEX "itineraries_shareToken_idx" ON "itineraries"("shareToken");
