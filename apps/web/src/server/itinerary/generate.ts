import { daysBetween } from "@via/core/dates";
import { mockGenerate } from "@via/core/itinerary/mock-engine";
import { buildItineraryPrompt } from "@via/core/itinerary/prompt";
import { itinerarySchema, type Itinerary } from "@via/core/itinerary/schema";
import { planTrip, planToItinerary, planForPrompt, type TripPlan } from "@via/ml/planner";
import { liveAllowedForLength, GUARDRAILS } from "@via/integrations/guardrails";
import {
  generateLive,
  maxTokensFor,
  modelFor,
} from "@via/integrations/claude-engine";
import {
  getCachedItinerary,
  itineraryCacheKey,
  setCachedItinerary,
} from "@via/integrations/cache";
import { NO_USAGE, type TokenUsage } from "@via/integrations/pricing";
import {
  cityDays,
  cityPoints,
  weatherNotes,
  withWeather,
} from "@via/integrations/weather";
import type { GenerationSource } from "@via/integrations/usage";
import type {
  GenerationContext,
  ExperienceContext,
  EventContext,
  GenerationEngine,
} from "@via/core/types";

/**
 * Resolves which engine to use. `mock` is the dev/zero-cost default. Even in
 * `live` mode we force `mock` when the API key is missing or the trip exceeds
 * the live-day cost ceiling, so we never make an expensive or doomed call.
 */
export function resolveEngine(
  requested: GenerationEngine,
  totalDays: number,
): GenerationEngine {
  const configured =
    (process.env.GENERATION_ENGINE as GenerationEngine) || "mock";
  const wantLive = requested === "live" && configured === "live";
  if (!wantLive) return "mock";
  if (!process.env.ANTHROPIC_API_KEY) return "mock";
  if (!liveAllowedForLength(totalDays)) return "mock";
  return "live";
}

/** Give up on Claude this long into a request (the route allows 300 s). */
const LIVE_TIMEOUT_MS = 240_000;

export interface GenerateResult {
  itinerary: Itinerary;
  engine: GenerationEngine;
  /** What actually produced the itinerary. */
  source: GenerationSource;
  /** "fallback" when Claude was tried and failed, so the planner's version was used. */
  status: "ok" | "fallback";
  /** The Claude model, when one wrote it. */
  model: string | null;
  usage: TokenUsage;
  costUsdMicros: number;
  latencyMs: number;
  rawPrompt: string;
  rawResponse: string;
  fallbackReason?: string;
}

/**
 * Generates a full itinerary:
 *  1. the planner picks the route, nights per city and what goes in each slot;
 *  2. live: Claude (Sonnet 5.5) writes the trip from that plan, or a cached
 *     copy of an identical earlier run is reused;
 *  3. mock, or when Claude fails: the planner's own itinerary.
 * The user always gets a result; a transient API failure never blocks planning.
 */
interface GenerateParams {
  ctx: GenerationContext;
  experiences: ExperienceContext[];
  events: EventContext[];
  requested: GenerationEngine;
  audit: { userId: string; tripId: string };
  /** False when the trip already has an itinerary (the user wants a new one). */
  useCache: boolean;
  /** A plan the traveler picked from the options; otherwise the planner plans now. */
  plan?: TripPlan;
  /** The group's net votes by place name. */
  votes?: ReadonlyMap<string, number>;
  onText?: (delta: string) => void;
  /**
   * Phase 5.7 instant plans: called with the planner's own itinerary just
   * before Claude starts writing (live, cache miss only), so it can be shown
   * at once. Not called when the result is immediate (mock, cache, no plan).
   */
  onDraft?: (draft: Itinerary) => Promise<void>;
}

/**
 * Weather goes on after writing (Open-Meteo, see @via/integrations/weather):
 * it's fetched for the planned route while Claude writes, and never enters
 * the prompt, so the prompt and its caches stay the same from day to day.
 */
export async function generateItinerary(
  params: GenerateParams,
): Promise<GenerateResult> {
  const { ctx, experiences, events } = params;
  const plan =
    params.plan ??
    planTrip({
      trip: ctx.trip,
      prefs: ctx.prefs,
      experiences,
      events,
      votes: params.votes,
    });
  const points = cityPoints(experiences);
  const notesFor = (days: { city: string; date: string }[]) =>
    weatherNotes(cityDays(days, points)).catch(() => new Map<string, string>());
  const early = plan.days.length ? notesFor(plan.days) : null;

  const result = await writeItinerary(params, plan);
  const notes = await (early ?? notesFor(result.itinerary));
  return { ...result, itinerary: withWeather(result.itinerary, notes) };
}

async function writeItinerary(
  params: GenerateParams,
  plan: TripPlan,
): Promise<GenerateResult> {
  const { ctx, experiences, events, requested, audit, useCache, onText } =
    params;
  const totalDays = daysBetween(ctx.trip.startDate, ctx.trip.endDate);
  const engine = resolveEngine(requested, totalDays);
  const offline = (
    source: GenerationSource,
    status: "ok" | "fallback",
    fallbackReason?: string,
  ): GenerateResult => ({
    itinerary:
      plan.days.length > 0
        ? planToItinerary(plan, ctx.prefs)
        : mockGenerate(ctx, experiences, events, ctx.trip.countries[0] ?? "IT"),
    engine,
    source: plan.days.length > 0 ? source : "mock",
    status,
    model: null,
    usage: NO_USAGE,
    costUsdMicros: 0,
    latencyMs: 0,
    rawPrompt: plan.days.length > 0 ? planForPrompt(plan) : "",
    // Saved with the itinerary, so a fallback says why Claude's version wasn't used.
    rawResponse: fallbackReason ? `[planner fallback] ${fallbackReason}` : "",
    fallbackReason,
  });

  if (engine === "mock" || plan.days.length === 0)
    return offline("planner", "ok");

  const planText = planForPrompt(plan);
  const model = modelFor("full");
  const parts = buildItineraryPrompt(ctx, experiences, events, {
    plan: planText,
  });
  const cacheKey = itineraryCacheKey(model, [
    parts.instructions,
    parts.catalog,
    parts.user,
  ]);

  if (useCache) {
    const hit = itinerarySchema.safeParse(await getCachedItinerary(cacheKey));
    if (hit.success) {
      return {
        ...offline("cache", "ok"),
        itinerary: hit.data,
        source: "cache",
        model,
        rawPrompt: planText,
      };
    }
  }

  if (params.onDraft) await params.onDraft(planToItinerary(plan, ctx.prefs));

  try {
    const live = await generateLive(ctx, experiences, events, {
      job: "full",
      plan: planText,
      maxTokens: maxTokensFor(totalDays, GUARDRAILS.liveMaxTokens),
      timeoutMs: LIVE_TIMEOUT_MS,
      onText,
      audit,
    });
    await setCachedItinerary(cacheKey, live.itinerary);
    return {
      itinerary: live.itinerary,
      engine,
      source: "claude",
      status: "ok",
      model: live.model,
      usage: live.usage,
      costUsdMicros: live.costUsdMicros,
      latencyMs: live.latencyMs,
      rawPrompt: live.rawPrompt,
      rawResponse: live.rawResponse,
    };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Claude generation failed";
    console.error(
      `[generate] Claude failed, using the planner's itinerary: ${reason}`,
    );
    return offline("planner", "fallback", reason);
  }
}
