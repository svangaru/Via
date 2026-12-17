import { mockGenerate } from "@via/core/itinerary/mock-engine";
import { generateLive, modelFor } from "@via/integrations/claude-engine";
import { resolveEngine } from "@/server/itinerary/generate";
import { GUARDRAILS } from "@via/integrations/guardrails";
import { NO_USAGE, type TokenUsage } from "@via/integrations/pricing";
import type { GenerationSource } from "@via/integrations/usage";
import { daysBetween } from "@via/core/dates";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { GenerationContext, ExperienceContext, EventContext, GenerationEngine } from "@via/core/types";

export interface RegenerateResult {
  day: ItineraryDay;
  engine: GenerationEngine;
  source: GenerationSource;
  status: "ok" | "fallback";
  model: string | null;
  usage: TokenUsage;
  costUsdMicros: number;
  latencyMs: number;
}

/** What the model needs to redo one day: the trip's shape and what to avoid repeating. */
export function dayRedoPlan(currentDays: ItineraryDay[], target: ItineraryDay, lockedDayNumbers: number[]): string {
  const outline = currentDays
    .map((d) => `Day ${d.day_number} (${d.date}): ${d.city}, ${d.day_theme}${lockedDayNumbers.includes(d.day_number) ? " [fixed]" : ""}`)
    .join("\n");
  const current = [target.morning.activity, target.afternoon.activity, target.evening.activity].filter(Boolean);
  return [
    `Redo day ${target.day_number} only. Keep it in ${target.city} on ${target.date}.`,
    target.transport_from_previous ? `It is a travel day: ${target.transport_from_previous.mode}, ${target.transport_from_previous.duration}. Keep that journey.` : "",
    `The traveler wants something different from the current plan for this day: ${current.join("; ")}. Use other catalog places in ${target.city} where possible, and don't repeat places used on other days.`,
    `TRIP OUTLINE:\n${outline}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Regenerates a single day while keeping the rest fixed. Live: Claude
 * (Haiku 5.5) rewrites the day from the trip outline. Mock, or when Claude
 * fails: the deterministic engine picks an alternate for the same city.
 */
export async function regenerateDay(params: {
  ctx: GenerationContext;
  experiences: ExperienceContext[];
  events: EventContext[];
  currentDays: ItineraryDay[];
  dayNumber: number;
  lockedDayNumbers: number[];
  requested: GenerationEngine;
  audit: { userId: string; tripId: string };
}): Promise<RegenerateResult> {
  const { ctx, experiences, events, currentDays, dayNumber, lockedDayNumbers, requested, audit } = params;
  const target = currentDays.find((d) => d.day_number === dayNumber);
  if (!target) throw new Error(`Day ${dayNumber} not found`);

  const totalDays = daysBetween(ctx.trip.startDate, ctx.trip.endDate);
  const engine = resolveEngine(requested, totalDays);

  const mockResult = (status: "ok" | "fallback"): RegenerateResult => {
    // Nudge prefs to produce an alternate for the same city.
    const alt = mockGenerate(
      { trip: ctx.trip, prefs: { ...ctx.prefs, food: Math.min(10, ctx.prefs.food + 1) } },
      experiences,
      events,
      ctx.trip.countries[0] ?? "IT",
    );
    const candidate =
      alt.find((d) => d.city === target.city && d.morning.activity !== target.morning.activity) ??
      alt[dayNumber - 1] ??
      target;
    return {
      day: { ...candidate, day_number: target.day_number, date: target.date, city: target.city },
      engine,
      source: "mock",
      status,
      model: null,
      usage: NO_USAGE,
      costUsdMicros: 0,
      latencyMs: 0,
    };
  };

  if (engine === "mock") return mockResult("ok");

  try {
    const live = await generateLive(ctx, experiences, events, {
      job: "day",
      plan: dayRedoPlan(currentDays, target, lockedDayNumbers),
      dayStart: dayNumber,
      dayEnd: dayNumber,
      maxTokens: GUARDRAILS.liveDayMaxTokens,
      timeoutMs: 50_000,
      audit,
    });
    return {
      day: { ...live.itinerary[0], day_number: target.day_number, date: target.date },
      engine,
      source: "claude",
      status: "ok",
      model: live.model,
      usage: live.usage,
      costUsdMicros: live.costUsdMicros,
      latencyMs: live.latencyMs,
    };
  } catch (err) {
    console.error(`[regenerate] ${modelFor("day")} failed, using the mock day:`, err instanceof Error ? err.message : err);
    return mockResult("fallback");
  }
}
