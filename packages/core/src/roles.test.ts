import { describe, expect, it } from "vitest";
import { hasRole, isInviteToken, roleAfterJoin } from "./roles";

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
