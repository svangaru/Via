/**
 * Flexible plans (phase 5.5): change one slot, backups, "I missed this" and
 * re-planning the rest of a day. Pure: the server loads the catalog and the
 * itinerary, these functions decide, and nothing here saves anything.
 *
 * "Open at that time" uses what the catalog knows today: the time of day a
 * place suits (best_time_of_day, or its category) and its season. Real opening
 * hours from Google aren't stored yet (phase 4, deferred); when they are, they
 * belong in `suitsSlot`.
 */

import type { DayAlternates, ItineraryDay, SlotAlternate } from "@via/core/itinerary/schema";
import type { ExperienceContext } from "@via/core/types";
import { distanceKm, isEveningPlace, isNightOnly, slotFit, SLOTS, type SlotName } from "./planner";
import type { ScoredPlace } from "./scoring";

export { SLOTS, type SlotName };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Every place name used anywhere in the itinerary (skipped slots included: they're still on the plan). */
export function usedNames(days: ItineraryDay[]): Set<string> {
  return new Set(days.flatMap((d) => SLOTS.map((s) => d[s].activity)));
}

/** A slot with no real place in it: free time, a dinner note, check-in. */
export function isOpenSlot(slot: ItineraryDay["morning"], catalog: ReadonlyMap<string, ExperienceContext>): boolean {
  return !catalog.has(slot.activity) && !slot.activity.startsWith("More time at ");
}

/** Free time the traveler could fill (dinner notes and travel notes are not free). */
export function isFreeTime(slot: ItineraryDay["morning"]): boolean {
  return /^free time\b/i.test(slot.activity) || /at your own pace/i.test(slot.activity);
}

/**
 * Whether a place suits a slot: evenings take evening places only, nightlife
 * never runs in daytime, long places (5 h or more) only start in the morning,
 * and a place tagged for particular times of day keeps to them.
 */
export function suitsSlot(p: ExperienceContext, slot: SlotName): boolean {
  if (slot === "evening") return isEveningPlace(p);
  if (isNightOnly(p)) return false;
  if (slot === "afternoon" && p.hours >= 5) return false;
  const times = (p.best_time_of_day ?? []).filter((t) => t !== "night");
  return times.length === 0 || times.includes(slot);
}

export interface Alternative extends SlotAlternate {
  score: number;
  /** From the place being replaced, when it's a catalog place. */
  distanceKm: number | null;
}

/**
 * Places that could take a slot: same city, suit the time of day, not already
 * in the trip, ranked by the planner's score plus how well they fit the slot.
 * `near` (the place being replaced) adds a distance penalty, for "nearby".
 */
export function slotAlternatives(params: {
  day: ItineraryDay;
  slot: SlotName;
  /** Scored catalog (the planner's shortlist for this trip, best first). */
  scored: ScoredPlace[];
  used: Set<string>;
  count?: number;
  near?: { lat: number; lng: number } | null;
  /** Names to leave out (alternatives the traveler already turned down). */
  exclude?: Iterable<string>;
  /** "Raining" (phase 5.7): only places with an indoor setting. */
  indoorOnly?: boolean;
}): Alternative[] {
  const { day, slot, scored, used, count = 3, near = null, indoorOnly = false } = params;
  const exclude = new Set(params.exclude ?? []);
  const city = norm(day.city);
  return scored
    .filter((p) => norm(p.city) === city && !used.has(p.name) && !exclude.has(p.name) && suitsSlot(p, slot))
    .filter((p) => !indoorOnly || p.setting === "indoor")
    .map((p) => {
      const km = near ? distanceKm(near, p) : null;
      // 1 point per km, so a place across town has to be clearly better.
      const rank = p.score + slotFit(p, slot) - (km ?? 0);
      return { p, km, rank };
    })
    .sort((a, b) => b.rank - a.rank || a.p.name.localeCompare(b.p.name))
    .slice(0, count)
    .map(({ p, km }) => ({
      name: p.name,
      description: p.description,
      hours: p.hours,
      cost_usd: p.cost_usd,
      category: p.category,
      score: Math.round(p.score),
      distanceKm: km === null ? null : Math.round(km * 10) / 10,
    }));
}

/**
 * 1–2 backups per slot for the whole trip, saved with it. A backup is never a
 * place already in the trip, and no place is a backup twice on one day.
 */
export function backupsForTrip(days: ItineraryDay[], scored: ScoredPlace[], perSlot = 2): Record<number, DayAlternates> {
  const used = usedNames(days);
  const out: Record<number, DayAlternates> = {};
  for (const day of days) {
    const taken = new Set(used);
    const alts: DayAlternates = { morning: [], afternoon: [], evening: [] };
    for (const slot of SLOTS) {
      const list = slotAlternatives({ day, slot, scored, used: taken, count: perSlot });
      for (const a of list) taken.add(a.name);
      alts[slot] = list.map(({ name, description, hours, cost_usd, category }) => ({ name, description, hours, cost_usd, category }));
    }
    out[day.day_number] = alts;
  }
  return out;
}

function placeTips(p: Pick<ExperienceContext, "description" | "requires_booking" | "book_ahead_days">, note?: string): string {
  const booking = p.requires_booking ? ` Book ahead${p.book_ahead_days ? ` (at least ${p.book_ahead_days} days before)` : ""}.` : "";
  return `${note ? `${note} ` : ""}${p.description}${booking}`.trim();
}

const freeTime = (day: ItineraryDay, hours = 3): ItineraryDay["morning"] => ({
  activity: `Free time in ${day.city}`,
  location: day.city,
  duration_hours: hours,
  cost_usd: 0,
  tips: "",
});

function withTotal(before: ItineraryDay, after: ItineraryDay): ItineraryDay {
  const slotsCost = (d: ItineraryDay) => SLOTS.reduce((s, k) => s + d[k].cost_usd, 0);
  return {
    ...after,
    daily_total_cost_usd: Math.max(0, Math.round((before.daily_total_cost_usd - slotsCost(before) + slotsCost(after)) * 100) / 100),
  };
}

/**
 * Puts a catalog place in one slot and nothing else changes: the day's total
 * follows the slot's cost, and a "More time at <old place>" slot right after
 * becomes free time (the long visit it continued is gone).
 */
export function putPlace(day: ItineraryDay, slot: SlotName, place: ExperienceContext, note?: string): ItineraryDay {
  const old = day[slot];
  const next: ItineraryDay = {
    ...day,
    [slot]: {
      activity: place.name,
      location: place.city,
      duration_hours: place.hours,
      cost_usd: place.cost_usd,
      tips: placeTips(place, note),
    },
  };
  const i = SLOTS.indexOf(slot);
  const after = SLOTS[i + 1];
  if (after && next[after].activity === `More time at ${old.activity}`) next[after] = freeTime(day);
  return withTotal(day, next);
}

/** Puts any slot content in (a slot Claude wrote for "Something else"). */
export function putSlot(day: ItineraryDay, slot: SlotName, content: ItineraryDay["morning"]): ItineraryDay {
  const old = day[slot];
  const next: ItineraryDay = { ...day, [slot]: { ...content, skipped: undefined } };
  const i = SLOTS.indexOf(slot);
  const after = SLOTS[i + 1];
  if (after && next[after].activity === `More time at ${old.activity}`) next[after] = freeTime(day);
  return withTotal(day, next);
}

/** "I missed this": the slot stays on the day, marked skipped. */
export function markSkipped(day: ItineraryDay, slot: SlotName): ItineraryDay {
  return { ...day, [slot]: { ...day[slot], skipped: true } };
}

export interface MoveTarget {
  dayNumber: number;
  date: string;
  slot: SlotName;
}

/**
 * Where a missed place could go: a later day in the same city with free time
 * in a slot the place suits (any slot when it isn't a catalog place).
 */
export function moveTargets(
  days: ItineraryDay[],
  fromDay: number,
  slot: SlotName,
  catalog: ReadonlyMap<string, ExperienceContext>,
): MoveTarget[] {
  const day = days.find((d) => d.day_number === fromDay);
  if (!day) return [];
  const place = catalog.get(day[slot].activity);
  const city = norm(day.city);
  const out: MoveTarget[] = [];
  for (const d of days) {
    if (d.day_number <= fromDay || norm(d.city) !== city) continue;
    for (const s of SLOTS) {
      if (!isFreeTime(d[s])) continue;
      if (place && !suitsSlot(place, s)) continue;
      out.push({ dayNumber: d.day_number, date: d.date, slot: s });
    }
  }
  return out;
}

/**
 * Moves a skipped slot's activity into a free slot on a later day. The source
 * slot becomes free time; returns both changed days.
 */
export function moveSlot(
  from: ItineraryDay,
  slot: SlotName,
  to: ItineraryDay,
  toSlot: SlotName,
  catalog: ReadonlyMap<string, ExperienceContext>,
): { from: ItineraryDay; to: ItineraryDay } {
  const content = from[slot];
  const place = catalog.get(content.activity);
  const movedFrom = putSlot(from, slot, freeTime(from, content.duration_hours || 3));
  const note = `Moved from day ${from.day_number}.`;
  const movedTo = place
    ? putPlace(to, toSlot, place, note)
    : putSlot(to, toSlot, { ...content, tips: `${note} ${content.tips}`.trim() });
  return { from: movedFrom, to: movedTo };
}

// ── Re-plan the rest of today ───────────────────────────────────────────────

/** Local slot windows in minutes from midnight: [start, end). */
export const SLOT_WINDOWS: Record<SlotName, [number, number]> = {
  morning: [9 * 60, 13 * 60],
  afternoon: [13 * 60, 18 * 60],
  evening: [18 * 60, 22 * 60 + 30],
};

export interface ReplanChange {
  slot: SlotName;
  before: string;
  after: string;
  kind: "kept" | "moved" | "dropped" | "freed";
}

export interface Replan {
  day: ItineraryDay;
  changes: ReplanChange[];
  /** Activities that no longer fit today (not booked). */
  dropped: string[];
  /** Booked activities kept where they were. */
  keptBooked: string[];
}

interface Item {
  slot: SlotName;
  content: ItineraryDay["morning"];
  place: ExperienceContext | null;
  booked: boolean;
  value: number;
}

/**
 * The rest of today from `nowMinutes` (local time in the day's zone): slots
 * already over stay as they are; the remaining activities are shifted to
 * later slots or dropped so the day fits, keeping their order. Anything with a
 * booking stays in its slot. Returns null when no slot is left today.
 *
 * Chooses the arrangement that keeps the most value (planner score, else
 * popularity) and, on ties, moves the fewest things.
 */
export function replanRestOfDay(params: {
  day: ItineraryDay;
  nowMinutes: number;
  catalog: ReadonlyMap<string, ExperienceContext>;
  /** Planner scores by name, when known. */
  scores?: ReadonlyMap<string, number>;
}): Replan | null {
  const { day, nowMinutes, catalog, scores } = params;
  const open = SLOTS.filter((s) => SLOT_WINDOWS[s][1] > nowMinutes);
  if (open.length === 0) return null;

  const capacity = (s: SlotName) => (SLOT_WINDOWS[s][1] - Math.max(SLOT_WINDOWS[s][0], nowMinutes)) / 60;
  const windowHours = (s: SlotName) => (SLOT_WINDOWS[s][1] - SLOT_WINDOWS[s][0]) / 60;
  const items: Item[] = open
    .map((slot) => {
      const content = day[slot];
      const place = catalog.get(content.activity) ?? null;
      const value = place ? (scores?.get(place.name) ?? place.popularity * 10) : isFreeTime(content) ? 0 : 20;
      return { slot, content, place, booked: !!place?.requires_booking, value };
    })
    .filter((it) => !it.content.skipped && !isFreeTime(it.content));

  const fits = (it: Item, s: SlotName) => {
    if (it.place && !suitsSlot(it.place, s)) return false;
    if (!it.place && s !== it.slot) return false; // notes (dinner, "More time at") stay put
    const need = Math.min(it.content.duration_hours || 1, windowHours(s));
    return capacity(s) >= need * 0.75;
  };

  const fixed = new Map<SlotName, Item>();
  for (const it of items) if (it.booked) fixed.set(it.slot, it);
  const movable = items.filter((it) => !it.booked);

  // Small search: at most three items over at most three slots.
  let best: { assign: (SlotName | null)[]; value: number; moves: number } | null = null;
  const assign: (SlotName | null)[] = [];
  const walk = (i: number, lastIdx: number, taken: Set<SlotName>, value: number, moves: number) => {
    if (i === movable.length) {
      if (!best || value > best.value || (value === best.value && moves < best.moves)) best = { assign: [...assign], value, moves };
      return;
    }
    const it = movable[i];
    const from = SLOTS.indexOf(it.slot);
    for (const s of open) {
      const idx = SLOTS.indexOf(s);
      // Only later or the same slot, order kept, one activity per slot.
      if (idx < from || idx <= lastIdx || taken.has(s) || fixed.has(s) || !fits(it, s)) continue;
      taken.add(s);
      assign.push(s);
      walk(i + 1, idx, taken, value + it.value, moves + (s === it.slot ? 0 : 1));
      assign.pop();
      taken.delete(s);
    }
    assign.push(null);
    walk(i + 1, lastIdx, taken, value, moves + 1);
    assign.pop();
  };
  walk(0, -1, new Set(), 0, 0);
  const chosen = (best as { assign: (SlotName | null)[] } | null)?.assign ?? movable.map(() => null);

  let next: ItineraryDay = { ...day };
  const placed = new Map<SlotName, Item>(fixed);
  movable.forEach((it, i) => {
    const s = chosen[i];
    if (s) placed.set(s, it);
  });
  const changes: ReplanChange[] = [];
  for (const s of open) {
    const before = day[s];
    const it = placed.get(s);
    if (it) {
      const moved = it.slot !== s;
      if (moved) {
        next = it.place
          ? putPlace(next, s, it.place, `Moved from the ${it.slot}.`)
          : putSlot(next, s, it.content);
      }
      changes.push({ slot: s, before: before.activity, after: it.content.activity, kind: moved ? "moved" : "kept" });
    } else if (!isFreeTime(before) && !before.skipped) {
      next = putSlot(next, s, freeTime(day, capacity(s)));
      changes.push({ slot: s, before: before.activity, after: next[s].activity, kind: "freed" });
    }
  }
  const dropped = movable.filter((_, i) => chosen[i] === null).map((it) => it.content.activity);
  for (const name of dropped) {
    const c = changes.find((x) => x.before === name && x.kind === "freed");
    if (c) c.kind = "dropped";
  }
  return { day: next, changes, dropped, keptBooked: [...fixed.values()].map((it) => it.content.activity) };
}

/** Minutes past local midnight in a zone, for re-planning "from now". */
export function localMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/** The local calendar date (YYYY-MM-DD) in a zone. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

// ── Today view (phase 5.7) ──────────────────────────────────────────────────

/** Where the day is now: the slot under way (null before or after the day) and the next one. */
export function slotNow(nowMinutes: number): { current: SlotName | null; next: SlotName | null } {
  const current = SLOTS.find((s) => nowMinutes >= SLOT_WINDOWS[s][0] && nowMinutes < SLOT_WINDOWS[s][1]) ?? null;
  const next = SLOTS.find((s) => SLOT_WINDOWS[s][0] > nowMinutes) ?? null;
  return { current, next };
}

export interface NearbyFood {
  name: string;
  description: string;
  cost_usd: number;
  distanceKm: number;
  lat: number;
  lng: number;
}

/**
 * "Need food nearby": food places in the catalog nearest a point, within
 * `maxKm`, closest first. Places already in the trip are fine (it's a meal,
 * not a slot change); nothing is saved.
 */
export function foodNearby(params: {
  near: { lat: number; lng: number };
  catalog: Iterable<ExperienceContext>;
  count?: number;
  maxKm?: number;
}): NearbyFood[] {
  const { near, count = 5, maxKm = 5 } = params;
  const out: NearbyFood[] = [];
  for (const p of params.catalog) {
    if (!/^food/.test(p.category)) continue;
    const km = distanceKm(near, p);
    if (km > maxKm) continue;
    out.push({ name: p.name, description: p.description, cost_usd: p.cost_usd, distanceKm: Math.round(km * 10) / 10, lat: p.lat, lng: p.lng });
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name)).slice(0, count);
}
