/**
 * Price table for paid API calls, so every usage row carries its cost at the
 * moment it was made (prices change; old rows keep what they cost then).
 *
 * Claude prices are USD per million tokens, first-party API rates. Cache
 * writes use the 5-minute TTL (1.25× input); cache reads are listed per model.
 * Above 100K prompt tokens Haiku 5.5 costs $0.50 / $2.50 (handled below).
 * Check https://www.anthropic.com/pricing when adding a model or if the bill
 * and these numbers disagree.
 */

export interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
  cacheWritePerMTok: number;
  cacheReadPerMTok: number;
}

export const CLAUDE_PRICES: Record<string, ModelPrice> = {
  "claude-sonnet-5-5": { inputPerMTok: 2, outputPerMTok: 10, cacheWritePerMTok: 2.5, cacheReadPerMTok: 0.1 },
  "claude-haiku-5-5": { inputPerMTok: 0.1, outputPerMTok: 0.5, cacheWritePerMTok: 0.125, cacheReadPerMTok: 0.01 },
  "claude-opus-5-5": { inputPerMTok: 4, outputPerMTok: 20, cacheWritePerMTok: 5, cacheReadPerMTok: 0.2 },
};

/** Haiku 5.5 charges more once a prompt passes 100K tokens. */
const HAIKU_LONG_PROMPT: ModelPrice = { inputPerMTok: 0.5, outputPerMTok: 2.5, cacheWritePerMTok: 0.625, cacheReadPerMTok: 0.05 };

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export const NO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}

/**
 * Cost of one Claude call in millionths of a dollar. An unknown model is
 * priced as Sonnet 5.5 (and logged), so a typo never records a free call.
 */
export function claudeCostMicros(model: string, usage: TokenUsage): number {
  let price = CLAUDE_PRICES[model];
  if (!price) {
    console.warn(`[pricing] no price for ${model}; using Sonnet 5.5 prices`);
    price = CLAUDE_PRICES["claude-sonnet-5-5"];
  }
  const promptTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  if (model.startsWith("claude-haiku-5-5") && promptTokens > 100_000) price = HAIKU_LONG_PROMPT;

  // Dollars per million tokens × tokens = micro-dollars.
  const micros =
    usage.inputTokens * price.inputPerMTok +
    usage.outputTokens * price.outputPerMTok +
    usage.cacheWriteTokens * price.cacheWritePerMTok +
    usage.cacheReadTokens * price.cacheReadPerMTok;
  return Math.round(micros);
}

/** "$0.0123" from micro-dollars, for logs and the admin page. */
export function formatMicros(micros: number | bigint): string {
  const dollars = Number(micros) / 1_000_000;
  return dollars < 0.01 && dollars > 0 ? `$${dollars.toFixed(4)}` : `$${dollars.toFixed(2)}`;
}
