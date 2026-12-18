/**
 * Who sees what on a trip or group link (phase 5.7). Former members are told
 * what happened (deleted, removed, left); everyone else gets the same
 * "not on this trip" answer whether the trip exists, was deleted or never
 * existed, so a link never reveals whether a trip was there.
 */
export interface DeletedTripRecord {
  tripName: string;
  organizerFirstName: string;
  /** UTC ISO */
  deletedAt: string;
  memberIds: string[];
}

export type TripAccess =
  | { kind: "member" }
  | { kind: "removed" }
  | { kind: "left" }
  | { kind: "deleted"; tripName: string; deletedBy: string; deletedAt: string }
  | { kind: "outsider" };

export function decideTripAccess(input: {
  userId: string;
  /** The trip row exists. */
  exists: boolean;
  /** The user is its owner or a collaborator. */
  member: boolean;
  /** Why the user is no longer on it, if they were (trip_departures). */
  departure: "removed" | "left" | null;
  /** The deleted-trip record for this id, if any. */
  deleted: DeletedTripRecord | null;
}): TripAccess {
  if (input.exists) {
    if (input.member) return { kind: "member" };
    if (input.departure) return { kind: input.departure };
    return { kind: "outsider" };
  }
  const d = input.deleted;
  if (d && d.memberIds.includes(input.userId)) {
    return { kind: "deleted", tripName: d.tripName, deletedBy: d.organizerFirstName, deletedAt: d.deletedAt };
  }
  return { kind: "outsider" };
}
