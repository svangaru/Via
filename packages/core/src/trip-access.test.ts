import { describe, expect, it } from "vitest";
import { decideTripAccess, type DeletedTripRecord } from "./trip-access";

const me = "11111111-1111-4111-8111-111111111111";
const record = (memberIds: string[]): DeletedTripRecord => ({
  tripName: "Lisbon with friends",
  organizerFirstName: "Sam",
  deletedAt: "2026-12-18T10:00:00.000Z",
  memberIds,
});

describe("decideTripAccess", () => {
  it("lets members in", () => {
    expect(decideTripAccess({ userId: me, exists: true, member: true, departure: null, deleted: null })).toEqual({ kind: "member" });
  });

  it("tells a former member the trip was deleted, by whom and when", () => {
    expect(decideTripAccess({ userId: me, exists: false, member: false, departure: null, deleted: record(["x", me]) })).toEqual({
      kind: "deleted",
      tripName: "Lisbon with friends",
      deletedBy: "Sam",
      deletedAt: "2026-12-18T10:00:00.000Z",
    });
  });

  it("tells removed and left apart", () => {
    expect(decideTripAccess({ userId: me, exists: true, member: false, departure: "removed", deleted: null }).kind).toBe("removed");
    expect(decideTripAccess({ userId: me, exists: true, member: false, departure: "left", deleted: null }).kind).toBe("left");
  });

  it("gives outsiders the same answer whether the trip exists, was deleted or never existed", () => {
    const answers = [
      decideTripAccess({ userId: me, exists: true, member: false, departure: null, deleted: null }), // live trip
      decideTripAccess({ userId: me, exists: false, member: false, departure: null, deleted: record(["someone-else"]) }), // deleted, never on it
      decideTripAccess({ userId: me, exists: false, member: false, departure: null, deleted: null }), // never existed
    ];
    for (const a of answers) expect(a).toEqual({ kind: "outsider" });
  });
});
