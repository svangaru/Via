-- Phase 1: Supabase Auth replaces NextAuth; Row Level Security on every table.
--
-- Supabase exposes every table in the `public` schema through its REST API,
-- reachable with the publishable key. RLS decides what that API (and the
-- future iPhone app, and Supabase Realtime) may see. The web server connects
-- through Prisma as the table owner, which bypasses RLS, and keeps checking
-- access in code as before.

-- 1. NextAuth is gone ---------------------------------------------------------

DROP TABLE IF EXISTS "sessions";
DROP TABLE IF EXISTS "accounts";

-- Users created by NextAuth have ids Supabase Auth doesn't know, so they can't
-- sign in again. Remove them (their trips cascade). Pre-launch: test data only.
DELETE FROM "users";
ALTER TABLE "users" DROP COLUMN IF EXISTS "emailVerified";

-- 2. A profile row in public.users for every Supabase Auth user ---------------

CREATE OR REPLACE FUNCTION public.handle_auth_user_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, email, "displayName", "avatarUrl", "createdAt", "lastLogin")
  VALUES (
    NEW.id,
    NEW.email,
    LEFT(COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'), 100),
    NEW.raw_user_meta_data ->> 'avatar_url',
    now(),
    NEW.last_sign_in_at
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_auth_user_signed_in()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.users SET "lastLogin" = NEW.last_sign_in_at WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_auth_user_deleted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.users WHERE id = OLD.id;
  RETURN OLD;
END;
$$;

-- Only the auth triggers call these; nobody should through the API.
REVOKE EXECUTE ON FUNCTION public.handle_auth_user_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_auth_user_signed_in() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_auth_user_deleted() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS via_on_auth_user_created ON auth.users;
CREATE TRIGGER via_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_created();

DROP TRIGGER IF EXISTS via_on_auth_user_signed_in ON auth.users;
CREATE TRIGGER via_on_auth_user_signed_in
  AFTER UPDATE OF last_sign_in_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_signed_in();

DROP TRIGGER IF EXISTS via_on_auth_user_deleted ON auth.users;
CREATE TRIGGER via_on_auth_user_deleted
  AFTER DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_deleted();

-- 3. Helpers for policies -------------------------------------------------------
-- In a schema the REST API doesn't expose. SECURITY DEFINER so a policy on
-- trips can look at trip_collaborators (and back) without recursing.

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO anon, authenticated;

-- The caller's role on a trip: 'owner', 'editor', 'viewer', or NULL.
CREATE OR REPLACE FUNCTION private.trip_role(p_trip_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.id = p_trip_id AND t."createdBy" = (SELECT auth.uid())
    ) THEN 'owner'
    ELSE (
      SELECT c.role FROM public.trip_collaborators c
      WHERE c."tripId" = p_trip_id AND c."userId" = (SELECT auth.uid())
    )
  END;
$$;

CREATE OR REPLACE FUNCTION private.itinerary_trip_id(p_itinerary_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT i."tripId" FROM public.itineraries i WHERE i.id = p_itinerary_id;
$$;

CREATE OR REPLACE FUNCTION private.itinerary_day_trip_id(p_day_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT i."tripId"
  FROM public.itinerary_days d
  JOIN public.itineraries i ON i.id = d."itineraryId"
  WHERE d.id = p_day_id;
$$;

GRANT EXECUTE ON FUNCTION private.trip_role(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.itinerary_trip_id(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.itinerary_day_trip_id(uuid) TO anon, authenticated;

-- 4. RLS on every table in public ----------------------------------------------
-- Includes country_experiences partitions and _prisma_migrations. A table with
-- RLS on and no policy is closed to the API; the parent table's policies
-- govern queries that go through country_experiences.

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);
  END LOOP;
END;
$$;

-- 5. Policies -----------------------------------------------------------------

-- Reference data: readable by everyone, written only by the server.
CREATE POLICY "reference data is public" ON "countries"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "reference data is public" ON "country_experiences"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "reference data is public" ON "live_events"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "reference data is public" ON "accommodations"
  FOR SELECT TO anon, authenticated USING (true);

-- Profiles: each user reads and edits their own.
CREATE POLICY "read own profile" ON "users"
  FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
CREATE POLICY "update own profile" ON "users"
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- Trips: members read; owner and editors change; only the owner deletes.
CREATE POLICY "members read trips" ON "trips"
  FOR SELECT TO authenticated USING (private.trip_role(id) IS NOT NULL);
CREATE POLICY "users create own trips" ON "trips"
  FOR INSERT TO authenticated WITH CHECK ("createdBy" = (SELECT auth.uid()));
CREATE POLICY "owner and editors update trips" ON "trips"
  FOR UPDATE TO authenticated
  USING (private.trip_role(id) IN ('owner', 'editor'))
  WITH CHECK (private.trip_role(id) IN ('owner', 'editor'));
CREATE POLICY "owner deletes trips" ON "trips"
  FOR DELETE TO authenticated USING ("createdBy" = (SELECT auth.uid()));

-- Collaborators: members see who's on the trip; only the owner manages it.
CREATE POLICY "members read collaborators" ON "trip_collaborators"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "owner manages collaborators" ON "trip_collaborators"
  FOR ALL TO authenticated
  USING (private.trip_role("tripId") = 'owner')
  WITH CHECK (private.trip_role("tripId") = 'owner');

-- Trip children: members read; owner and editors write.
CREATE POLICY "members read" ON "trip_preferences"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "owner and editors write" ON "trip_preferences"
  FOR ALL TO authenticated
  USING (private.trip_role("tripId") IN ('owner', 'editor'))
  WITH CHECK (private.trip_role("tripId") IN ('owner', 'editor'));

CREATE POLICY "members read" ON "itineraries"
  FOR SELECT TO authenticated USING (private.trip_role("tripId") IS NOT NULL);
CREATE POLICY "owner and editors write" ON "itineraries"
  FOR ALL TO authenticated
  USING (private.trip_role("tripId") IN ('owner', 'editor'))
  WITH CHECK (private.trip_role("tripId") IN ('owner', 'editor'));

CREATE POLICY "members read" ON "itinerary_days"
  FOR SELECT TO authenticated
  USING (private.trip_role(private.itinerary_trip_id("itineraryId")) IS NOT NULL);
CREATE POLICY "owner and editors write" ON "itinerary_days"
  FOR ALL TO authenticated
  USING (private.trip_role(private.itinerary_trip_id("itineraryId")) IN ('owner', 'editor'))
  WITH CHECK (private.trip_role(private.itinerary_trip_id("itineraryId")) IN ('owner', 'editor'));

CREATE POLICY "members read" ON "itinerary_day_experiences"
  FOR SELECT TO authenticated
  USING (private.trip_role(private.itinerary_day_trip_id("itineraryDayId")) IS NOT NULL);
CREATE POLICY "owner and editors write" ON "itinerary_day_experiences"
  FOR ALL TO authenticated
  USING (private.trip_role(private.itinerary_day_trip_id("itineraryDayId")) IN ('owner', 'editor'))
  WITH CHECK (private.trip_role(private.itinerary_day_trip_id("itineraryDayId")) IN ('owner', 'editor'));

CREATE POLICY "members read" ON "itinerary_day_events"
  FOR SELECT TO authenticated
  USING (private.trip_role(private.itinerary_day_trip_id("itineraryDayId")) IS NOT NULL);
CREATE POLICY "owner and editors write" ON "itinerary_day_events"
  FOR ALL TO authenticated
  USING (private.trip_role(private.itinerary_day_trip_id("itineraryDayId")) IN ('owner', 'editor'))
  WITH CHECK (private.trip_role(private.itinerary_day_trip_id("itineraryDayId")) IN ('owner', 'editor'));

-- Cost log: each user reads their own; only the server writes.
CREATE POLICY "read own generation logs" ON "generation_logs"
  FOR SELECT TO authenticated USING ("userId" = (SELECT auth.uid()));
