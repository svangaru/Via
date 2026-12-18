-- Phase 5 (Dec 18, 2026): live updates with Supabase Realtime.
-- Additive only: one function, triggers, and one policy. No table changes.
--
-- Design: Broadcast from the database to a private channel per trip
-- ("trip:<id>"), not postgres_changes. Each message carries only which table
-- changed and how ({table, op}), never row data; the page then refetches
-- through the app's own access checks. Joining a private channel needs the
-- SELECT policy on realtime.messages below, so only the trip's members (owner
-- or collaborator, via private.trip_role) receive anything. postgres_changes
-- was ruled out because DELETE events skip RLS and can't be filtered.
--
-- realtime.send catches its own errors (it raises a warning), so a broadcast
-- that fails never fails the write that caused it.

CREATE OR REPLACE FUNCTION private.broadcast_trip_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  row_data jsonb := to_jsonb(COALESCE(NEW, OLD));
  trip_id text := CASE WHEN TG_TABLE_NAME = 'trips' THEN row_data ->> 'id' ELSE row_data ->> 'tripId' END;
BEGIN
  IF trip_id IS NOT NULL THEN
    PERFORM realtime.send(
      jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP),
      'change',
      'trip:' || trip_id,
      true
    );
  END IF;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.broadcast_trip_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER via_live_trips AFTER UPDATE ON "trips"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_activity_votes AFTER INSERT OR UPDATE OR DELETE ON "activity_votes"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_day_comments AFTER INSERT OR UPDATE OR DELETE ON "day_comments"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_trip_availability AFTER INSERT OR UPDATE OR DELETE ON "trip_availability"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_trip_activity AFTER INSERT ON "trip_activity"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_group_votes AFTER INSERT OR UPDATE OR DELETE ON "group_votes"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_weather_swap_decisions AFTER INSERT ON "weather_swap_decisions"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_itineraries AFTER INSERT OR UPDATE ON "itineraries"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_trip_member_flights AFTER INSERT OR UPDATE OR DELETE ON "trip_member_flights"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_trip_member_preferences AFTER INSERT OR UPDATE OR DELETE ON "trip_member_preferences"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_trip_member_budgets AFTER INSERT OR UPDATE OR DELETE ON "trip_member_budgets"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();
CREATE TRIGGER via_live_trip_collaborators AFTER INSERT OR UPDATE OR DELETE ON "trip_collaborators"
  FOR EACH ROW EXECUTE FUNCTION private.broadcast_trip_change();

-- Who may receive a trip's messages: its members only.
CREATE POLICY "via trip members receive trip broadcasts" ON "realtime"."messages"
  FOR SELECT TO authenticated
  USING (
    "realtime"."messages"."extension" = 'broadcast'
    AND (SELECT realtime.topic()) ~ '^trip:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.trip_role(substring((SELECT realtime.topic()) FROM 6)::uuid) IS NOT NULL
  );
