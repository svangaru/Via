/**
 * Phase 5.7: a trip's plan state. Pure; the server reads the columns.
 *
 * - A trip is the plan when trips.status = "confirmed"; the active plan is its
 *   current version (itineraries.isActive), which every edit moves.
 * - A planner draft is "writing" while Claude writes its text
 *   (itineraries.writingSince). If the function writing it died, the draft
 *   counts as finished after DRAFT_WRITING_STALE_MS, so a trip never stays locked.
 */

/** Longer than the generate route's 300 s limit, so a live write is never cut short. */
export const DRAFT_WRITING_STALE_MS = 6 * 60_000;

export function stillWriting(writingSince: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!writingSince) return false;
  const since = typeof writingSince === "string" ? new Date(writingSince) : writingSince;
  return now.getTime() - since.getTime() < DRAFT_WRITING_STALE_MS;
}

/** "Sam" from "Sam Rivera", else the email's local part ("sam.r"). */
export function firstName(user: { name: string | null; email: string }): string {
  const fromName = user.name?.trim().split(/\s+/)[0];
  return (fromName || user.email.split("@")[0] || "Someone").slice(0, 100);
}
