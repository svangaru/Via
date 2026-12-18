/**
 * Budget levels for group trips (phase 5, Dec 18, 2026). Each member says the
 * most they're comfortable spending; the group can afford the lowest of those.
 * The organizer picks the trip's level, which defaults to that, and the
 * planner gets the level's daily amount (USD per person per day, the same
 * unit as the wizard's daily budget, $30–600).
 */

export const BUDGET_LEVELS = [
  { key: "budget", label: "Budget", perDayUsd: 80, blurb: "Hostels and guesthouses, street food, free sights" },
  { key: "moderate", label: "Moderate", perDayUsd: 150, blurb: "Simple hotels, casual restaurants, a few paid sights" },
  { key: "comfortable", label: "Comfortable", perDayUsd: 250, blurb: "Good hotels, sit-down dinners, guided visits" },
  { key: "luxury", label: "Luxury", perDayUsd: 450, blurb: "Top hotels, fine dining, private tours" },
] as const;

export type BudgetLevel = (typeof BUDGET_LEVELS)[number]["key"];
export const BUDGET_LEVEL_KEYS = BUDGET_LEVELS.map((l) => l.key) as [BudgetLevel, ...BudgetLevel[]];

export function isBudgetLevel(v: unknown): v is BudgetLevel {
  return typeof v === "string" && (BUDGET_LEVEL_KEYS as string[]).includes(v);
}

export function budgetLevelInfo(level: BudgetLevel) {
  return BUDGET_LEVELS.find((l) => l.key === level)!;
}

/** The level a daily amount falls in (halfway between levels' amounts). */
export function levelForDaily(usd: number): BudgetLevel {
  for (let i = 0; i < BUDGET_LEVELS.length - 1; i++) {
    const mid = (BUDGET_LEVELS[i].perDayUsd + BUDGET_LEVELS[i + 1].perDayUsd) / 2;
    if (usd < mid) return BUDGET_LEVELS[i].key;
  }
  return BUDGET_LEVELS[BUDGET_LEVELS.length - 1].key;
}

/** The level everyone can afford: the lowest anyone picked, or null when nobody has. */
export function affordableLevel(picks: (BudgetLevel | null | undefined)[]): BudgetLevel | null {
  let lowest: number | null = null;
  for (const p of picks) {
    if (!p) continue;
    const i = BUDGET_LEVEL_KEYS.indexOf(p);
    if (i >= 0 && (lowest === null || i < lowest)) lowest = i;
  }
  return lowest === null ? null : BUDGET_LEVEL_KEYS[lowest];
}

/** The trip's level: the organizer's pick, else what the group can afford. */
export function tripBudgetLevel(chosen: string | null | undefined, affordable: BudgetLevel | null): BudgetLevel | null {
  return isBudgetLevel(chosen) ? chosen : affordable;
}

/** Rough per-person cost of the trip at a level (no flights), whole dollars. */
export function levelTripUsd(level: BudgetLevel, days: number): number {
  return budgetLevelInfo(level).perDayUsd * Math.max(1, days);
}
