import Anthropic from "@anthropic-ai/sdk";
import { itinerarySchema, type Itinerary } from "@via/core/itinerary/schema";
import {
  buildItineraryPrompt,
  promptForLog,
  type PromptParts,
} from "@via/core/itinerary/prompt";
import type {
  GenerationContext,
  ExperienceContext,
  EventContext,
} from "@via/core/types";
import {
  addUsage,
  claudeCostMicros,
  NO_USAGE,
  type TokenUsage,
} from "./pricing";
import { logApiUsage } from "./usage";

/**
 * Live itinerary writing via the Anthropic API (server-side only).
 *
 * Two jobs, two models:
 *  - full trips: ANTHROPIC_MODEL_FULL, default Claude Sonnet 5.5, writes the
 *    whole trip from the planner's route and day plan;
 *  - day redos: ANTHROPIC_MODEL_DAY, default Claude Haiku 5.5.
 *
 * The response is validated with Zod; on failure we retry once with the error,
 * then throw so the caller falls back to the planner's own itinerary. Every
 * attempt is written to api_usage with its real token counts and cost.
 */

export type ClaudeJob = "full" | "day";

export const DEFAULT_MODELS: Record<ClaudeJob, string> = {
  full: "claude-sonnet-5-5",
  day: "claude-haiku-5-5",
};

export function modelFor(job: ClaudeJob): string {
  const env =
    job === "full"
      ? process.env.ANTHROPIC_MODEL_FULL
      : process.env.ANTHROPIC_MODEL_DAY;
  return env?.trim() || DEFAULT_MODELS[job];
}

/**
 * Thinking off: our token budgets are sized for the JSON alone, and the plan
 * already did the reasoning. Haiku 5.5 takes `disabled`; Sonnet 5.5 rejects
 * it and takes `between_tools` instead (no thinking without tool calls).
 * Other models keep their defaults.
 */
export function thinkingParamsFor(model: string): {
  thinking?: { type: "disabled" } | { type: "between_tools" };
} {
  if (model.startsWith("claude-haiku-5"))
    return { thinking: { type: "disabled" } };
  if (model.startsWith("claude-sonnet-5-5"))
    return { thinking: { type: "between_tools" } };
  return {};
}

/** Output budget: about 900 tokens a day plus headroom, capped. */
export function maxTokensFor(days: number, cap: number): number {
  return Math.min(cap, 1000 + days * 900);
}

export interface LiveResult {
  itinerary: Itinerary;
  model: string;
  usage: TokenUsage;
  costUsdMicros: number;
  latencyMs: number;
  rawPrompt: string;
  rawResponse: string;
}

export interface LiveOptions {
  job: ClaudeJob;
  /** The planner's plan (planForPrompt output). */
  plan?: string;
  dayStart?: number;
  dayEnd?: number;
  lockedSummary?: string;
  maxTokens: number;
  /** Give up after this long (the route's time limit minus a margin). */
  timeoutMs?: number;
  onText?: (delta: string) => void;
  audit: { userId: string; tripId?: string | null };
}

let client: Anthropic | undefined;
function getClient(): Anthropic {
  if (client) return client;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  client = new Anthropic({ apiKey });
  return client;
}

export function extractJsonArray(text: string): unknown {
  const clean = text.replace(/```json|```/g, "").trim();
  const start = clean.indexOf("[");
  const end = clean.lastIndexOf("]");
  if (start === -1 || end === -1)
    throw new Error("no JSON array found in response");
  return JSON.parse(clean.slice(start, end + 1));
}

export function usageFrom(u: Anthropic.Usage): TokenUsage {
  return {
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
  };
}

/** System blocks: instructions, then the catalog, each a cache breakpoint. */
export function systemBlocks(parts: PromptParts): Anthropic.TextBlockParam[] {
  return [
    {
      type: "text",
      text: parts.instructions,
      cache_control: { type: "ephemeral" },
    },
    { type: "text", text: parts.catalog, cache_control: { type: "ephemeral" } },
  ];
}

async function callOnce(
  model: string,
  parts: PromptParts,
  opts: LiveOptions,
  signal: AbortSignal | undefined,
): Promise<{
  text: string;
  usage: TokenUsage;
  stopReason: string | null;
  latencyMs: number;
}> {
  const started = Date.now();
  const stream = getClient().messages.stream(
    {
      model,
      max_tokens: opts.maxTokens,
      ...thinkingParamsFor(model),
      system: systemBlocks(parts),
      messages: [{ role: "user", content: parts.user }],
    },
    { signal },
  );
  if (opts.onText) stream.on("text", opts.onText);

  try {
    const final = await stream.finalMessage();
    const text = final.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const usage = usageFrom(final.usage);
    const latencyMs = Date.now() - started;
    await logApiUsage({
      ...opts.audit,
      provider: "anthropic",
      route: opts.job === "full" ? "generate" : "regen_day",
      model,
      usage,
      costUsdMicros: claudeCostMicros(model, usage),
      latencyMs,
      status: "ok",
    });
    return { text, usage, stopReason: final.stop_reason, latencyMs };
  } catch (err) {
    // A failed or aborted stream may still have billed input; record what we know.
    const partial = stream.currentMessage?.usage;
    const usage = partial ? usageFrom(partial) : NO_USAGE;
    await logApiUsage({
      ...opts.audit,
      provider: "anthropic",
      route: opts.job === "full" ? "generate" : "regen_day",
      model,
      usage,
      costUsdMicros: claudeCostMicros(model, usage),
      latencyMs: Date.now() - started,
      status: "error",
    });
    throw err;
  }
}

export async function generateLive(
  ctx: GenerationContext,
  experiences: ExperienceContext[],
  events: EventContext[],
  opts: LiveOptions,
): Promise<LiveResult> {
  const model = modelFor(opts.job);
  const signal = opts.timeoutMs
    ? AbortSignal.timeout(opts.timeoutMs)
    : undefined;
  const base = {
    plan: opts.plan,
    dayStart: opts.dayStart,
    dayEnd: opts.dayEnd,
    lockedSummary: opts.lockedSummary,
  };
  const firstParts = buildItineraryPrompt(ctx, experiences, events, base);

  let parts = firstParts;
  let usage = NO_USAGE;
  let latencyMs = 0;
  let rawResponse = "";

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await callOnce(model, parts, opts, signal);
    usage = addUsage(usage, res.usage);
    latencyMs += res.latencyMs;
    rawResponse = res.text;

    let problem: string;
    if (res.stopReason === "refusal") {
      throw new Error("Claude declined this request");
    } else if (res.stopReason === "max_tokens") {
      problem = "the answer was cut off at the token limit; keep tips shorter";
    } else {
      try {
        const itinerary = itinerarySchema.parse(extractJsonArray(res.text));
        return {
          itinerary,
          model,
          usage,
          costUsdMicros: claudeCostMicros(model, usage),
          latencyMs,
          rawPrompt: promptForLog(firstParts),
          rawResponse,
        };
      } catch (err) {
        problem =
          err instanceof Error ? err.message.slice(0, 1500) : String(err);
      }
    }
    console.warn(
      `[claude] ${opts.job} attempt ${attempt + 1} unusable (${res.stopReason}): ${problem.slice(0, 500)}`,
    );
    if (attempt === 1)
      throw new Error(`Claude's itinerary failed validation twice: ${problem}`);
    parts = buildItineraryPrompt(ctx, experiences, events, {
      ...base,
      validationError: problem,
    });
  }
  throw new Error("unreachable");
}
