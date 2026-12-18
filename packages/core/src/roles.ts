/**
 * Trip roles (phase 5). The database enforces the same rules through RLS
 * (private.trip_role); the web server uses Prisma, which bypasses RLS, so it
 * checks them here.
 *
 *  owner  – created the trip; everything, including members, invites, delete
 *  editor – changes the plan: preferences, routes, day redos, swaps, versions
 *  viewer – reads and exports
 */

export type TripRole = "owner" | "editor" | "viewer";
export type InviteRole = Exclude<TripRole, "owner">;

const RANK: Record<TripRole, number> = { viewer: 1, editor: 2, owner: 3 };

export function isTripRole(value: unknown): value is TripRole {
  return value === "owner" || value === "editor" || value === "viewer";
}

/** True when `role` is at least `needed`. */
export function hasRole(role: TripRole | null | undefined, needed: TripRole): boolean {
  return !!role && RANK[role] >= RANK[needed];
}

/** Joining by link never lowers a role someone already has. */
export function roleAfterJoin(current: TripRole | null, invite: InviteRole): TripRole {
  return current && RANK[current] >= RANK[invite] ? current : invite;
}

/** Invite tokens: 32 lowercase hex characters. */
export function isInviteToken(token: string): boolean {
  return /^[a-f0-9]{32}$/.test(token);
}

export const ROLE_LABEL: Record<TripRole, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
};

/**
 * "Use this plan" (phase 5.7): the owner and editors confirm a trip; on a
 * group trip only the organizer (the owner), who has the final say.
 */
export function canConfirmPlan(role: TripRole | null | undefined, isGroupTrip: boolean): boolean {
  return isGroupTrip ? role === "owner" : hasRole(role, "editor");
}

/** Only the owner turns a confirmed trip back into a plan in progress. */
export function canUndoConfirm(role: TripRole | null | undefined): boolean {
  return role === "owner";
}
