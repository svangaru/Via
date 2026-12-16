import { getSupabaseServerClient } from "@/server/supabase";

/**
 * Returns the signed-in user's id (their Supabase Auth id, which is also
 * users.id), or null when unauthenticated. getClaims() verifies the session
 * token's signature, so the id can be trusted.
 */
export async function getCurrentUserId(): Promise<string | null> {
  const { data, error } = await getSupabaseServerClient().auth.getClaims();
  if (error || !data) return null;
  return typeof data.claims.sub === "string" ? data.claims.sub : null;
}

/** Thrown by route handlers to short-circuit with a specific HTTP status. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Returns the user id or throws a 401 HttpError. */
export async function requireUserId(): Promise<string> {
  const userId = await getCurrentUserId();
  if (!userId) throw new HttpError(401, "Sign in required");
  return userId;
}
