-- Phase 5 (Dec 18, 2026): a budget level the whole group can afford.
-- Additive only: one nullable column on trips and one new table.

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "budgetLevel" VARCHAR(12);

-- CreateTable
CREATE TABLE "trip_member_budgets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "level" VARCHAR(12) NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trip_member_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trip_member_budgets_tripId_userId_key" ON "trip_member_budgets"("tripId", "userId");

-- AddForeignKey
ALTER TABLE "trip_member_budgets" ADD CONSTRAINT "trip_member_budgets_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_member_budgets" ADD CONSTRAINT "trip_member_budgets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "trips" ADD CONSTRAINT "trips_budgetLevel_check" CHECK ("budgetLevel" IS NULL OR "budgetLevel" IN ('budget', 'moderate', 'comfortable', 'luxury'));
ALTER TABLE "trip_member_budgets" ADD CONSTRAINT "trip_member_budgets_level_check" CHECK ("level" IN ('budget', 'moderate', 'comfortable', 'luxury'));

-- RLS: a member reads and writes only their own row. The group sees only the
-- lowest level (worked out on the server), never whose it is.
ALTER TABLE "trip_member_budgets" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members own row" ON "trip_member_budgets"
  FOR ALL TO authenticated
  USING ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL)
  WITH CHECK ("userId" = (SELECT auth.uid()) AND private.trip_role("tripId") IS NOT NULL);
