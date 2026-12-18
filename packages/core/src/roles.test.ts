import { describe, expect, it } from "vitest";
import { hasRole, isInviteToken, roleAfterJoin, canConfirmPlan, canUndoConfirm } from "./roles";

describe("trip roles", () => {
  it("ranks owner over editor over viewer", () => {
    expect(hasRole("owner", "editor")).toBe(true);
    expect(hasRole("editor", "editor")).toBe(true);
    expect(hasRole("viewer", "editor")).toBe(false);
    expect(hasRole("viewer", "viewer")).toBe(true);
    expect(hasRole(null, "viewer")).toBe(false);
  });

  it("never lowers a role when someone joins by link", () => {
    expect(roleAfterJoin(null, "viewer")).toBe("viewer");
    expect(roleAfterJoin("viewer", "editor")).toBe("editor");
    expect(roleAfterJoin("editor", "viewer")).toBe("editor");
    expect(roleAfterJoin("owner", "editor")).toBe("owner");
  });

  it("accepts only 32-character hex invite tokens", () => {
    expect(isInviteToken("a".repeat(32))).toBe(true);
    expect(isInviteToken("A".repeat(32))).toBe(false);
    expect(isInviteToken("a".repeat(31))).toBe(false);
    expect(isInviteToken("../" + "a".repeat(29))).toBe(false);
  });
});

describe("canConfirmPlan / canUndoConfirm (phase 5.7)", () => {
  it("lets the owner and editors confirm an ordinary trip, not viewers", () => {
    expect(canConfirmPlan("owner", false)).toBe(true);
    expect(canConfirmPlan("editor", false)).toBe(true);
    expect(canConfirmPlan("viewer", false)).toBe(false);
    expect(canConfirmPlan(null, false)).toBe(false);
  });
  it("leaves the final say on a group trip to the organizer", () => {
    expect(canConfirmPlan("owner", true)).toBe(true);
    expect(canConfirmPlan("editor", true)).toBe(false);
    expect(canConfirmPlan("viewer", true)).toBe(false);
  });
  it("lets only the owner undo", () => {
    expect(canUndoConfirm("owner")).toBe(true);
    expect(canUndoConfirm("editor")).toBe(false);
    expect(canUndoConfirm("viewer")).toBe(false);
  });
});
