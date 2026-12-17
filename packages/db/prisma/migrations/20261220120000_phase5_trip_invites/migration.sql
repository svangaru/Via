-- Phase 5: invite links for group trips.
--
-- One live link per trip and role (editor or viewer). Resetting a link revokes
-- the old token; joining adds a trip_collaborators row (that table and its RLS
-- already exist). Additive only.

-- CreateTable
CREATE TABLE "trip_invites" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tripId" UUID NOT NULL,
    "role" VARCHAR(10) NOT NULL,
    "token" VARCHAR(32) NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMPTZ(6),

    CONSTRAINT "trip_invites_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trip_invites_role_check" CHECK ("role" IN ('editor', 'viewer'))
);

-- CreateIndex
CREATE UNIQUE INDEX "trip_invites_token_key" ON "trip_invites"("token");

-- CreateIndex
CREATE INDEX "trip_invites_tripId_idx" ON "trip_invites"("tripId");

-- AddForeignKey
ALTER TABLE "trip_invites" ADD CONSTRAINT "trip_invites_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_invites" ADD CONSTRAINT "trip_invites_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS ------------------------------------------------------------------------
-- Only the trip's owner sees its invite links; only the server writes.
ALTER TABLE "trip_invites" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner reads invites" ON "trip_invites"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") = 'owner');
