import { prisma } from "@via/db/client";
import type { TokenUsage } from "./pricing";

/**
 * The audit trail: who spent what. Two tables, read together by the
 * user_usage_daily / user_usage_totals views and the /admin/usage page.
 *
 *  - api_usage: one row per paid API call (every Claude attempt, including
 *    validation retries and failed calls that still billed tokens).
 *  - generation_logs: one row per generation request (a full trip or a day
 *    redo), saying what produced it, whether it worked, and its total cost.
 *
 * Writes never throw: a logging failure must not lose the user their trip.
 */

export type GenerationKind = "full" | "day";
export type GenerationSource = "claude" | "planner" | "cache" | "mock" | "none";
export type GenerationStatus = "ok" | "fallback" | "rate_limited" | "error";

export interface ApiCallRecord {
  userId?: string | null;
  tripId?: string | null;
  provider: "anthropic";
  route: "generate" | "regen_day" | "route_summary" | "slot_redo";
  model: string;
  usage: TokenUsage;
  costUsdMicros: number;
  latencyMs: number;
  status: "ok" | "error";
}

export async function logApiUsage(call: ApiCallRecord): Promise<void> {
  try {
    await prisma.apiUsage.create({
      data: {
        userId: call.userId ?? null,
        tripId: call.tripId ?? null,
        provider: call.provider,
        route: call.route,
        model: call.model,
        inputTokens: call.usage.inputTokens,
        outputTokens: call.usage.outputTokens,
        cacheReadTokens: call.usage.cacheReadTokens,
        cacheWriteTokens: call.usage.cacheWriteTokens,
        costUsdMicros: BigInt(call.costUsdMicros),
        latencyMs: call.latencyMs,
        status: call.status,
      },
    });
  } catch (err) {
    console.error("[usage] could not write api_usage row:", err instanceof Error ? err.message : err);
  }
}

export interface GenerationRecord {
  userId: string;
  tripId?: string | null;
  itineraryId?: string | null;
  kind: GenerationKind;
  /** What was asked for after guardrails: mock or live. */
  engine: "mock" | "live";
  source: GenerationSource;
  status: GenerationStatus;
  model?: string | null;
  usage?: TokenUsage;
  costUsdMicros?: number;
  latencyMs?: number;
}

export async function logGeneration(rec: GenerationRecord): Promise<void> {
  const u = rec.usage;
  const micros = rec.costUsdMicros ?? 0;
  try {
    await prisma.generationLog.create({
      data: {
        userId: rec.userId,
        tripId: rec.tripId ?? null,
        itineraryId: rec.itineraryId ?? null,
        kind: rec.kind,
        engine: rec.engine,
        source: rec.source,
        status: rec.status,
        model: rec.model ?? null,
        inputTokens: u?.inputTokens ?? 0,
        outputTokens: u?.outputTokens ?? 0,
        cacheReadTokens: u?.cacheReadTokens ?? 0,
        cacheWriteTokens: u?.cacheWriteTokens ?? 0,
        costUsd: micros / 1_000_000,
        costUsdMicros: BigInt(micros),
        latencyMs: rec.latencyMs ?? null,
      },
    });
  } catch (err) {
    console.error("[usage] could not write generation_logs row:", err instanceof Error ? err.message : err);
  }
}
