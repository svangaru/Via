import { Redis } from "@upstash/redis";

/**
 * Lazily-created Upstash Redis client (HTTP/REST, so it suits serverless:
 * no long-lived TCP connection per function instance).
 *
 * Optional: when the REST URL/token are unset, callers fall back to in-process
 * behavior (see rate-limit.ts). We never throw on a missing Redis so local dev
 * works without it.
 *
 * Reads UPSTASH_REDIS_REST_* (Upstash console), or the names the Vercel
 * Marketplace integration injects: VIA_REDIS_KV_REST_API_* (our database, with
 * the "VIA_REDIS" prefix Vercel added) or unprefixed KV_REST_API_*.
 */
let client: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (client !== undefined) return client;

  const env = process.env;
  const url = env.UPSTASH_REDIS_REST_URL || env.VIA_REDIS_KV_REST_API_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.VIA_REDIS_KV_REST_API_TOKEN || env.KV_REST_API_TOKEN;
  client = url && token ? new Redis({ url, token }) : null;
  return client;
}
