import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "./redis";
import { hitRateLimit } from "./rate-limit";
import type { GenerationKind } from "./usage";

/**
 * Cost guardrails for AI generation, so the Anthropic bill stays bounded and
 * one user can't drain the key:
 *
 *  - per-user daily caps on full trips and day redos (UTC days), in Upstash
 *    Redis via @upstash/ratelimit, or in memory when Redis is unavailable;
 *  - MAX_LIVE_DAYS: longer trips use the planner alone (no Claude call);
 *  - output token caps per call.
 *
 * All knobs can be changed with env vars, without a code change.
 */

function envInt(name: string, fallback: number): number {
  const v = process.env[name];
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export const GUARDRAILS = {
  dailyFullGenerations: envInt("GEN_DAILY_FULL_LIMIT", 10),
  dailyDayRegenerations: envInt("GEN_DAILY_DAY_LIMIT", 20),
  /** Trips longer than this never call Claude (cost ceiling). */
  maxLiveDays: envInt("GEN_MAX_LIVE_DAYS", 21),
  /** Output token cap for a full trip (the budget scales with days up to this). */
  liveMaxTokens: envInt("GEN_LIVE_MAX_TOKENS", 16000),
  /** Output token cap for a single-day redo. */
  liveDayMaxTokens: envInt("GEN_LIVE_DAY_MAX_TOKENS", 2000),
} as const;

export type { GenerationKind };

export class QuotaExceededError extends Error {
  resetAt: number;
  constructor(message: string, resetAt: number) {
    super(message);
    this.name = "QuotaExceededError";
    this.resetAt = resetAt;
  }
}

const limiters = new Map<GenerationKind, Ratelimit>();
function limiterFor(kind: GenerationKind, limit: number): Ratelimit | null {
  const redis = getRedis();
  if (!redis) return null;
  let rl = limiters.get(kind);
  if (!rl) {
    rl = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(limit, "1 d"),
      prefix: `via:gen:${kind}`,
      analytics: false,
    });
    limiters.set(kind, rl);
  }
  return rl;
}

/**
 * Throws QuotaExceededError if the user is over today's cap for `kind`.
 * Call it BEFORE any token-spending work, so rejections are free.
 * `unlimited` (admins) skips the cap; their calls are still audited.
 */
export async function assertWithinQuota(
  userId: string,
  kind: GenerationKind,
  opts: { unlimited?: boolean } = {},
): Promise<void> {
  if (opts.unlimited) return;
  const limit = kind === "full" ? GUARDRAILS.dailyFullGenerations : GUARDRAILS.dailyDayRegenerations;
  let allowed: boolean;
  let resetAt: number;

  const rl = limiterFor(kind, limit);
  try {
    if (!rl) throw new Error("no redis");
    const res = await rl.limit(userId);
    allowed = res.success;
    resetAt = res.reset;
  } catch {
    const day = new Date().toISOString().slice(0, 10);
    const res = await hitRateLimit(`gen:${kind}:${userId}:${day}`, limit, 24 * 60 * 60);
    allowed = res.allowed;
    resetAt = res.resetAt;
  }

  if (!allowed) {
    throw new QuotaExceededError(
      `Daily ${kind === "full" ? "itinerary" : "day redo"} limit reached (${limit} a day). Try again tomorrow.`,
      resetAt,
    );
  }
}

/** Whether a trip of `totalDays` may call Claude under the cost ceiling. */
export function liveAllowedForLength(totalDays: number): boolean {
  return totalDays <= GUARDRAILS.maxLiveDays;
}
