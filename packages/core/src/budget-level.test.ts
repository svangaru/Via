import { describe, expect, it } from "vitest";
import { affordableLevel, isBudgetLevel, levelForDaily, levelTripUsd, tripBudgetLevel } from "./budget-level";

describe("budget levels", () => {
  it("the group can afford the lowest pick", () => {
    expect(affordableLevel(["luxury", "moderate", "comfortable"])).toBe("moderate");
    expect(affordableLevel([null, "comfortable", undefined])).toBe("comfortable");
    expect(affordableLevel([])).toBeNull();
    expect(affordableLevel([null])).toBeNull();
  });

  it("the organizer's pick wins, else the affordable level", () => {
    expect(tripBudgetLevel("luxury", "budget")).toBe("luxury");
    expect(tripBudgetLevel(null, "budget")).toBe("budget");
    expect(tripBudgetLevel("nonsense", null)).toBeNull();
  });

  it("maps daily amounts to levels", () => {
    expect(levelForDaily(30)).toBe("budget");
    expect(levelForDaily(114)).toBe("budget");
    expect(levelForDaily(150)).toBe("moderate");
    expect(levelForDaily(200)).toBe("comfortable");
    expect(levelForDaily(350)).toBe("luxury");
    expect(levelForDaily(600)).toBe("luxury");
  });

  it("estimates a person's trip cost", () => {
    expect(levelTripUsd("moderate", 7)).toBe(1050);
    expect(isBudgetLevel("comfortable")).toBe(true);
    expect(isBudgetLevel("cheap")).toBe(false);
  });
});
