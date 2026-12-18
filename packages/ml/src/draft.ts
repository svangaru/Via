import type { Itinerary } from "@via/core/itinerary/schema";
import { SLOTS } from "./planner";

/**
 * Instant plans (phase 5.7): the planner's itinerary shows at once, then
 * Claude's text replaces it in place. The swap keeps the same days and
 * places: if Claude's days don't line up with the planner's (count, number,
 * date or city), the planner's version stays as it is; a slot where Claude
 * put a different place keeps the planner's slot. Everything else (themes,
 * tips, stays, transport notes) is Claude's.
 */
export function mergeWrittenDays(planner: Itinerary, written: Itinerary): { days: Itinerary; aligned: boolean; keptSlots: number } {
  const lines = (a: Itinerary[number], b: Itinerary[number]) => a.day_number === b.day_number && a.date === b.date && a.city === b.city;
  if (planner.length !== written.length || planner.some((d, i) => !lines(d, written[i]))) {
    return { days: planner, aligned: false, keptSlots: 0 };
  }
  let keptSlots = 0;
  const days = written.map((w, i) => {
    const p = planner[i];
    const out = { ...w };
    for (const s of SLOTS) {
      if (w[s].activity !== p[s].activity) {
        out[s] = p[s];
        keptSlots++;
      }
    }
    // Server-added fields come from the draft, never from Claude.
    if (p.weather_note && !out.weather_note) out.weather_note = p.weather_note;
    delete out.alternates;
    return out;
  });
  return { days, aligned: true, keptSlots };
}
