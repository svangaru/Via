import { randomUUID } from "node:crypto";
import { getRedis } from "@via/integrations/redis";
import type { ItineraryDay } from "@via/core/itinerary/schema";

/**
 * A change shown before it's saved (phase 5.7 Today view: "Something else"
 * through Haiku). The proposal stays on the server for 15 minutes, so
 * accepting saves exactly what was shown, never text sent back by the client.
 * Upstash Redis; an in-process map when Redis isn't set up (local dev).
 */
export interface SlotProposal {
  tripId: string;
  userId: string;
  /** The version it was made against; accepting fails if the plan has moved on. */
  baseItineraryId: string;
  dayNumber: number;
  slot: "morning" | "afternoon" | "evening";
  content: ItineraryDay["morning"];
  oldPlace: string;
}

const TTL_S = 15 * 60;
const memory = new Map<string, { value: SlotProposal; expires: number }>();
const key = (id: string) => `via:proposal:${id}`;

export async function saveProposal(p: SlotProposal): Promise<string> {
  const id = randomUUID();
  const redis = getRedis();
  if (redis) await redis.set(key(id), JSON.stringify(p), { ex: TTL_S });
  else memory.set(id, { value: p, expires: Date.now() + TTL_S * 1000 });
  return id;
}

/** Reads and removes a proposal (it can be accepted once). */
export async function takeProposal(id: string): Promise<SlotProposal | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const redis = getRedis();
  if (redis) {
    const raw = await redis.getdel<string | SlotProposal>(key(id));
    if (!raw) return null;
    return typeof raw === "string" ? (JSON.parse(raw) as SlotProposal) : raw;
  }
  const hit = memory.get(id);
  memory.delete(id);
  return hit && hit.expires > Date.now() ? hit.value : null;
}
