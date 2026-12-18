import { requireUserId, HttpError } from "@/server/session";
import { generateSchema } from "@via/core/api/schemas";
import { loadTripAs } from "@/server/trips";
import { groupPlanning, withoutVotedOut, planningTrip } from "@/server/group";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { generateItinerary } from "@/server/itinerary/generate";
import { hasActiveItinerary } from "@via/db/persist";
import { waitUntil } from "@vercel/functions";
import { writeTrip, DraftKeptError } from "@/server/itinerary/instant";
import { assertNotWriting } from "@/server/writing";
import { prisma } from "@via/db/client";
import {
  assertWithinQuota,
  QuotaExceededError,
} from "@via/integrations/guardrails";
import { logGeneration } from "@via/integrations/usage";
import { isAdminUser } from "@/server/admin";
import { chooseOption, linkOptionItinerary } from "@via/db/options";
import type { TripPlan } from "@via/ml/planner";
import { asTripPlan } from "@via/ml/options";

export const dynamic = "force-dynamic";
/** Sonnet writing a two-week trip can take a couple of minutes. */
export const maxDuration = 300;

/**
 * Streams itinerary generation progress to the client over SSE, then persists
 * the result and emits a final `done` event with the itinerary id. On a pick
 * (phase 5.7), `done` comes as soon as the planner's draft is saved, with
 * `writing: true`; Claude's text replaces the draft in place afterwards.
 *
 * Cost guardrails run BEFORE any token-spending work: unauthenticated and
 * over-quota requests are rejected for free, and the orchestrator forces the
 * mock engine when live isn't allowed.
 */
export async function POST(req: Request) {
  const started = Date.now();
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 401;
    return Response.json({ error: "Sign in required" }, { status });
  }

  const { tripId, engine, optionId } = generateSchema.parse(await req.json());

  let trip: Awaited<ReturnType<typeof loadTripAs>>;
  try {
    trip = await loadTripAs(userId, tripId, "editor");
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 404;
    return Response.json({ error: err instanceof Error ? err.message : "Trip not found" }, { status });
  }

  // Group trips (phase 5.6): the organizer makes the final pick.
  if (trip.groupStage && trip.role !== "owner") {
    return Response.json({ error: "On a group trip the organizer picks the route" }, { status: 403 });
  }
  // Phase 5.7: a new plan waits until the current one's details are written.
  try {
    await assertNotWriting(tripId);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Still writing" }, { status: 409 });
  }

  try {
    await assertWithinQuota(userId, "full", { unlimited: await isAdminUser(userId) });
  } catch (err) {
    if (err instanceof QuotaExceededError) {
      await logGeneration({
        userId,
        tripId,
        kind: "full",
        engine,
        source: "none",
        status: "rate_limited",
        latencyMs: Date.now() - started,
      });
      return Response.json(
        { error: err.message, resetAt: err.resetAt },
        { status: 429 },
      );
    }
    throw err;
  }

  // The pick is recorded once the quota allows writing it: one full trip per
  // pick, and seeing the options costs nothing.
  let plan: TripPlan | undefined;
  if (optionId) {
    const option = await chooseOption({ optionId, tripId, userId });
    if (!option) return Response.json({ error: "That plan is no longer available. Pick again" }, { status: 404 });
    plan = asTripPlan(option.plan);
    if (!plan) return Response.json({ error: "That plan could not be read. Pick again" }, { status: 409 });
  }

  const group = await groupPlanning(tripId, trip.preferences);
  const tripInput = planningTrip(dbToTripInput(trip, trip.preferences), group);
  const prefs = group.prefs;
  const countryCode = tripInput.countries[0] ?? "IT";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const send = (event: Record<string, unknown>) => {
        if (open) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const close = () => {
        if (open) controller.close();
        open = false;
      };

      // Phase 5.7 instant plans: on a pick, the planner's itinerary is saved
      // as soon as Claude starts writing and the traveler goes to it; Claude's
      // text replaces it in place when ready (or it stays if Claude fails).
      // The rest runs after the response ends (waitUntil, within maxDuration).
      let draftId: string | null = null;
      let draftSaved!: () => void;
      const drafted = new Promise<void>((resolve) => (draftSaved = resolve));

      const work = (async () => {
        try {
          send({ type: "phase", message: `Querying experiences for your ${countryCode} trip…`, progress: 0.1 });
          const { experiences, events } = await cachedGroundingContext(tripInput.countries, tripInput.startDate, tripInput.endDate);
          send({ type: "phase", message: "Scoring experiences against your preferences…", progress: 0.3 });
          send({ type: "phase", message: "Optimizing your route…", progress: 0.5 });
          const useCache = !(await hasActiveItinerary(tripId));

          let announced = false;
          const { itineraryId, result } = await writeTrip({
            tripId,
            experiences,
            events,
            instant: !!plan,
            afterSave: async (id) => {
              if (optionId) await linkOptionItinerary(optionId, id);
              if (trip.groupStage) {
                await prisma.trip.update({ where: { id: tripId }, data: { groupStage: "plan" } });
                await prisma.tripActivity.create({ data: { tripId, userId, kind: "route_picked" } });
              }
            },
            onDrafted: (id) => {
              draftId = id;
              draftSaved();
            },
            generate: (onDraft) =>
              generateItinerary({
                ctx: { trip: tripInput, prefs },
                // Voted-down places are out of both the plan and Claude's catalog.
                experiences: withoutVotedOut(experiences, group.out),
                events,
                votes: group.votes,
                requested: engine,
                audit: { userId, tripId },
                useCache,
                plan,
                onDraft,
                onText: () => {
                  if (announced) return;
                  announced = true;
                  send({ type: "phase", message: "Writing your trip…", progress: 0.7 });
                },
              }),
          });

          await logGeneration({
            userId,
            tripId,
            itineraryId,
            kind: "full",
            engine: result.engine,
            source: result.source,
            status: result.status,
            model: result.model,
            usage: result.usage,
            costUsdMicros: result.costUsdMicros,
            // Whole request, start to saved: planner + Claude (incl. retries) + save.
            // Claude's own time per call is in api_usage.latencyMs.
            latencyMs: Date.now() - started,
          });
          send({ type: "done", itineraryId, progress: 1 });
        } catch (err) {
          console.error("[generate] failed:", err instanceof Error ? err.message : err);
          // A draft the traveler already has stays as the trip's itinerary.
          const kept = err instanceof DraftKeptError ? err.draftId : null;
          await logGeneration({
            userId,
            tripId,
            itineraryId: kept ?? undefined,
            kind: "full",
            engine,
            source: kept ? "planner" : "none",
            status: kept ? "fallback" : "error",
            latencyMs: Date.now() - started,
          });
          if (!kept) send({ type: "error", message: err instanceof Error ? err.message : "Generation failed" });
        }
      })();

      waitUntil(work);
      await Promise.race([drafted, work]);
      if (draftId) send({ type: "done", itineraryId: draftId, writing: true, progress: 1 });
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

