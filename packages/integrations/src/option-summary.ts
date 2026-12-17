import Anthropic from "@anthropic-ai/sdk";
import type { PlanCard } from "@via/ml/options";
import { fallbackSummaries, parseSummaries, summaryPrompt } from "@via/ml/option-summary";
import { modelFor, thinkingParamsFor, usageFrom } from "./claude-engine";
import { claudeCostMicros, NO_USAGE } from "./pricing";
import { logApiUsage } from "./usage";

/**
 * One line per route card from the cheapest model (ANTHROPIC_MODEL_DAY,
 * default Claude Haiku 5.5): one call for the whole set, a few hundred
 * tokens (well under $0.001). Only with GENERATION_ENGINE=live; otherwise,
 * and when the call fails, runs past `timeoutMs` or returns something
 * unusable, the fact-based lines are used. Every call goes to api_usage as
 * route "route_summary". Never throws.
 */
export async function summarizeOptions(
  cards: PlanCard[],
  audit: { userId: string; tripId?: string | null },
  timeoutMs = 6000,
): Promise<{ lines: string[]; source: "claude" | "facts" }> {
  const facts = { lines: fallbackSummaries(cards), source: "facts" as const };
  if (cards.length === 0 || process.env.GENERATION_ENGINE !== "live" || !process.env.ANTHROPIC_API_KEY) return facts;

  const model = modelFor("day");
  const started = Date.now();
  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0 });
    const res = await client.messages.create(
      {
        model,
        max_tokens: 400,
        ...thinkingParamsFor(model),
        system: "You write the one-line pitches on route cards for a travel planner: warm, witty and brief, and strictly true to the facts you're given.",
        messages: [{ role: "user", content: summaryPrompt(cards) }],
      },
      { timeout: timeoutMs },
    );
    const usage = usageFrom(res.usage);
    await logApiUsage({
      ...audit,
      provider: "anthropic",
      route: "route_summary",
      model,
      usage,
      costUsdMicros: claudeCostMicros(model, usage),
      latencyMs: Date.now() - started,
      status: "ok",
    });
    if (res.stop_reason === "refusal") return facts;
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const lines = parseSummaries(text, cards.length);
    return lines ? { lines, source: "claude" } : facts;
  } catch (err) {
    console.warn("[route summary] using fact lines:", err instanceof Error ? err.message : err);
    await logApiUsage({
      ...audit,
      provider: "anthropic",
      route: "route_summary",
      model,
      usage: NO_USAGE,
      costUsdMicros: 0,
      latencyMs: Date.now() - started,
      status: "error",
    });
    return facts;
  }
}
