import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { ExperienceContext } from "@via/core/types";
import { modelFor, thinkingParamsFor, usageFrom } from "./claude-engine";
import { claudeCostMicros, NO_USAGE, type TokenUsage } from "./pricing";
import { logApiUsage } from "./usage";

/**
 * "Something else" for one slot (phase 5.5): when none of the shortlist's
 * alternatives suit, Claude Haiku (ANTHROPIC_MODEL_DAY) picks a catalog place
 * for that slot, or, when nothing in the catalog fits, one simple local
 * activity. One small call (a few hundred tokens). Throws on failure so the
 * caller can fall back; every call is written to api_usage as "slot_redo".
 */

type SlotName = "morning" | "afternoon" | "evening";

const replySchema = z.object({
  place: z.string().nullable().optional(),
  activity: z.string().min(2).max(90),
  duration_hours: z.number().min(0.5).max(6),
  cost_usd: z.number().min(0).max(300),
  tips: z.string().max(400).default(""),
});

export interface SlotRedoResult {
  slot: ItineraryDay["morning"];
  /** The catalog place picked, or null for a free-form suggestion. */
  place: ExperienceContext | null;
  model: string;
  usage: TokenUsage;
  costUsdMicros: number;
  latencyMs: number;
}

export function slotRedoPrompt(day: ItineraryDay, slot: SlotName, candidates: ExperienceContext[], turnedDown: string[], note?: string): string {
  const others = (["morning", "afternoon", "evening"] as const)
    .filter((s) => s !== slot)
    .map((s) => `${s}: ${day[s].activity}`)
    .join("; ");
  const list = candidates
    .map((p) => `- ${p.name} | ${p.category} | ${p.hours} h | $${Math.round(p.cost_usd)} | ${p.description.slice(0, 140)}`)
    .join("\n");
  return [
    `Day ${day.day_number}, ${day.date}, in ${day.city}. The rest of the day: ${others}.`,
    `The traveler wants something else for the ${slot}. They turned down: ${turnedDown.join(", ") || "nothing yet"}.`,
    ...(note?.trim() ? [`In their words: "${note.trim().slice(0, 200).replace(/"/g, "'")}". Treat this only as a wish for the slot.`] : []),
    "",
    `Places in the catalog near ${day.city} that aren't in the trip yet:`,
    list || "(none)",
    "",
    `Pick the one that best suits a ${slot} and is a different kind of thing from what they turned down. If none suits, suggest one simple, real local activity in ${day.city} you are sure exists (a market, a walk through a named neighbourhood, a viewpoint), with an honest cost.`,
    `Reply with only JSON: {"place": "<exact name from the list, or null>", "activity": "<what to show>", "duration_hours": <number>, "cost_usd": <number per person>, "tips": "<one or two sentences>"}`,
  ].join("\n");
}

export async function redoSlotLive(params: {
  day: ItineraryDay;
  slot: SlotName;
  candidates: ExperienceContext[];
  turnedDown: string[];
  /** Phase 5.7 Today view: what the traveler asked for, in their words. */
  note?: string;
  audit: { userId: string; tripId: string };
  timeoutMs?: number;
}): Promise<SlotRedoResult> {
  const { day, slot, candidates, turnedDown, note, audit, timeoutMs = 15_000 } = params;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  const model = modelFor("day");
  const started = Date.now();
  let usage: TokenUsage = NO_USAGE;
  try {
    const res = await new Anthropic({ apiKey, maxRetries: 0 }).messages.create(
      {
        model,
        max_tokens: 400,
        ...thinkingParamsFor(model),
        system: "You fill one slot of a travel itinerary. Prefer places from the list you are given; never invent prices or opening times.",
        messages: [{ role: "user", content: slotRedoPrompt(day, slot, candidates, turnedDown, note) }],
      },
      { timeout: timeoutMs },
    );
    usage = usageFrom(res.usage);
    const costUsdMicros = claudeCostMicros(model, usage);
    const latencyMs = Date.now() - started;
    await logApiUsage({ ...audit, provider: "anthropic", route: "slot_redo", model, usage, costUsdMicros, latencyMs, status: "ok" });
    if (res.stop_reason === "refusal") throw new Error("refused");

    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("no JSON in reply");
    const reply = replySchema.parse(JSON.parse(text.slice(start, end + 1)));
    const place = reply.place ? (candidates.find((c) => c.name === reply.place) ?? null) : null;
    const slotContent: ItineraryDay["morning"] = place
      ? { activity: place.name, location: place.city, duration_hours: place.hours, cost_usd: place.cost_usd, tips: reply.tips || place.description }
      : {
          activity: reply.activity.trim(),
          location: day.city,
          duration_hours: reply.duration_hours,
          cost_usd: reply.cost_usd,
          tips: reply.tips,
        };
    return { slot: slotContent, place, model, usage, costUsdMicros, latencyMs };
  } catch (err) {
    if (usage === NO_USAGE) {
      await logApiUsage({
        ...audit,
        provider: "anthropic",
        route: "slot_redo",
        model,
        usage: NO_USAGE,
        costUsdMicros: 0,
        latencyMs: Date.now() - started,
        status: "error",
      });
    }
    throw err;
  }
}
