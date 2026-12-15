import { Redis } from "@upstash/redis";

/**
 * Lazily-created Upstash Redis client (HTTP/REST, so it suits serverless:
 * no long-lived TCP connection per function instance).
 *
 * Optional: when the REST URL/token are unset, callers fall back to in-process
 * behavior (see rate-limit.ts). We never throw on a missing Redis so local dev
 * works without it.
 *
 * Reads UPSTASH_REDIS_REST_* (Upstash console) or KV_REST_API_* (the names the
 * Vercel Marketplace integration may inject).
 */
let client: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (client !== undefined) return client;

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  client = url && token ? new Redis({ url, token }) : null;
  return client;
}
