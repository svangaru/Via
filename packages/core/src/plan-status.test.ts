import { describe, expect, it } from "vitest";
import { DRAFT_WRITING_STALE_MS, firstName, stillWriting } from "./plan-status";

describe("stillWriting", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  it("is false with no marker", () => {
    expect(stillWriting(null, now)).toBe(false);
  });
  it("is true for a fresh draft", () => {
    expect(stillWriting(new Date(now.getTime() - 60_000), now)).toBe(true);
    expect(stillWriting(new Date(now.getTime() - 60_000).toISOString(), now)).toBe(true);
  });
  it("lets a stale draft go, so a killed writer never locks the trip", () => {
    expect(stillWriting(new Date(now.getTime() - DRAFT_WRITING_STALE_MS), now)).toBe(false);
  });
});

describe("firstName", () => {
  it("takes the first word of the name", () => {
    expect(firstName({ name: "  Sam Rivera ", email: "x@y.z" })).toBe("Sam");
  });
  it("falls back to the email's local part", () => {
    expect(firstName({ name: null, email: "sam.r@example.com" })).toBe("sam.r");
    expect(firstName({ name: "  ", email: "sam.r@example.com" })).toBe("sam.r");
  });
});
