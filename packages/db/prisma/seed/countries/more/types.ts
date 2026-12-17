import type { ExperienceSeed } from "../../lib/types";
import type { ExperienceDetails } from "../../lib/details";

/**
 * A country's second-pass places (Dec 16, 2026): more places per main city and
 * more cities. Appended to the country's seed; `details` merge into DETAILS.
 * Coordinates, prices and durations are curated estimates: spot-check them
 * like the rest of the seed before relying on them.
 */
export interface MoreSeed {
  experiences: ExperienceSeed[];
  details?: Record<string, ExperienceDetails>;
}
