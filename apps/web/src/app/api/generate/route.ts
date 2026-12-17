import { requireUserId, HttpError } from "@/server/session";
import { generateSchema } from "@via/core/api/schemas";
import { loadTripAs } from "@/server/trips";
import { groupPlanning, withoutVotedOut } from "@/server/group";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { generateItinerary } from "@/server/itinerary/generate";
import { persistItinerary, hasActiveItinerary } from "@via/db/persist";
import {
  assertWithinQuota,
  QuotaExceededError,
} from "@via/integrations/guardrails";
import { logGeneration } from "@via/integrations/usage";
import { isAdminUser } from "@/server/admin";
import { chooseOption, linkOptionItinerary } from "@via/db/options";
import type { TripPlan } from "@via/ml/planner";
import { scoredCatalog, withBackups } from "@/server/flex";

export const dynamic = "force-dynamic";
/** Sonnet writing a two-week trip can take a couple of minutes. */
export const maxDuration = 300;

/**
 * Streams itinerary generation progress to the client over SSE, then persists
 * the result and emits a final `done` event with the itinerary id.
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

  const tripInput = dbToTripInput(trip, trip.preferences);
  const group = await groupPlanning(tripId, trip.preferences);
  const prefs = group.prefs;
  const countryCode = tripInput.countries[0] ?? "IT";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Record<string, unknown>) =>
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        );

      try {
        send({
          type: "phase",
          message: `Querying experiences for your ${countryCode} trip…`,
          progress: 0.1,
        });
        const { experiences, events } = await cachedGroundingContext(
          tripInput.countries,
          tripInput.startDate,
          tripInput.endDate,
        );

        send({
          type: "phase",
          message: "Scoring experiences against your preferences…",
          progress: 0.3,
        });
        send({
          type: "phase",
          message: "Optimizing your route…",
          progress: 0.5,
        });

        let announced = false;
        const result = await generateItinerary({
          ctx: { trip: tripInput, prefs },
          // Voted-down places are out of both the plan and Claude's catalog.
          experiences: withoutVotedOut(experiences, group.out),
          events,
          votes: group.votes,
          requested: engine,
          audit: { userId, tripId },
          useCache: !(await hasActiveItinerary(tripId)),
          plan,
          onText: () => {
            if (announced) return;
            announced = true;
            send({
              type: "phase",
              message: "Writing your trip…",
              progress: 0.7,
            });
          },
        });

        send({ type: "phase", message: "Saving your trip…", progress: 0.9 });
        // 1–2 backups per slot, saved with the trip so they load instantly (phase 5.5).
        const playable = withoutVotedOut(experiences, group.out);
        const itinerary = withBackups(result.itinerary, scoredCatalog(tripInput, prefs, playable));
        const itineraryId = await persistItinerary({
          tripId,
          itinerary,
          modelVersion: result.model ?? result.source,
          generationSource: result.source,
          rawPrompt: result.rawPrompt,
          rawResponse: result.rawResponse,
          experiences,
          events,
        });

        if (optionId) await linkOptionItinerary(optionId, itineraryId);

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
        console.error(
          "[generate] failed:",
          err instanceof Error ? err.message : err,
        );
        await logGeneration({
          userId,
          tripId,
          kind: "full",
          engine,
          source: "none",
          status: "error",
          latencyMs: Date.now() - started,
        });
        send({
          type: "error",
          message: err instanceof Error ? err.message : "Generation failed",
        });
      } finally {
        controller.close();
      }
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

/** A stored plan, if it still has the shape the writer needs. */
function asTripPlan(value: unknown): TripPlan | undefined {
  const p = value as Partial<TripPlan> | null;
  if (!p || !Array.isArray(p.days) || !Array.isArray(p.stops) || p.days.length === 0) return undefined;
  return { ...(p as TripPlan), shortlist: [], notes: p.notes ?? [] };
}
