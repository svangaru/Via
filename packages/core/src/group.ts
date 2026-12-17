/**
 * Group planning (phase 5): everyone's sliders blended into one set, labels
 * for days that lean towards one person, and the group's votes on places.
 * Pure: the server loads the rows and the planner gets the results.
 */

import { CATEGORY_TO_PREF, PREF_DEFAULT, SLIDER_GROUPS, type PrefKey } from "./constants";
import type { Preferences } from "./types";

/** The sliders each person sets for themselves: what they want to do, and pace. */
export const PERSONAL_KEYS: PrefKey[] = [...SLIDER_GROUPS[0].sliders.map((s) => s.key), "pace"];

export type PersonalPrefs = Partial<Record<PrefKey, number>>;

export interface Voice {
  userId: string;
  name: string;
  prefs: PersonalPrefs;
}

/** Keeps only personal keys, as whole numbers 0–10. */
export function cleanPersonal(prefs: Record<string, unknown>): PersonalPrefs {
  const out: PersonalPrefs = {};
  for (const k of PERSONAL_KEYS) {
    const v = prefs[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.max(0, Math.min(10, Math.round(v)));
  }
  return out;
}

/**
 * One set of sliders for the group. Each interest is 60% the average and 40%
 * the strongest wish, so one person's passion isn't averaged away; pace is the
 * plain average. Everything else (budget, stays, flights) stays the trip's.
 */
export function blendPrefs(base: Preferences, voices: Voice[]): Preferences {
  if (voices.length === 0) return base;
  const out = { ...base };
  for (const k of PERSONAL_KEYS) {
    const values = voices.map((v) => v.prefs[k] ?? base[k] ?? PREF_DEFAULT);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const max = Math.max(...values);
    out[k] = Math.round(k === "pace" ? mean : 0.6 * mean + 0.4 * max);
  }
  return out;
}

export interface DayLeaning {
  userId: string;
  name: string;
  /** What the day has for them, e.g. "beach". */
  theme: string;
}

const THEME: Partial<Record<PrefKey, string>> = {
  food: "food",
  nature: "nature",
  city: "city",
  music: "music",
  beach: "beach",
  culture: "culture",
  nightlife: "nightlife",
  wellness: "wellness",
  photography: "photography",
  adventure: "adventure",
};

/**
 * Days that suit one person clearly more than the others ("Day 3 is for Sam's
 * beach day"). A day leans to someone when the places' categories score at
 * least 2 points (of 10) higher on their sliders than on the others' average.
 * Each person keeps only their strongest days, at most one in every two trip
 * days shared among the people (2 each on an 8-day trip for two), so a city
 * full of museums doesn't label every day for the museum lover. Only with two
 * or more people's sliders.
 */
export function dayLeanings(
  days: { day_number: number; categories: string[] }[],
  voices: Voice[],
  base: Preferences,
): Record<number, DayLeaning> {
  if (voices.length < 2) return {};
  const perPerson = Math.max(1, Math.floor(days.length / (2 * voices.length)));
  const candidates: { day: number; voice: number; margin: number; theme: string }[] = [];
  for (const day of days) {
    const keys = day.categories.map((c) => CATEGORY_TO_PREF[c]).filter((k): k is PrefKey => !!k);
    if (keys.length === 0) continue;
    const fit = (v: Voice) => keys.reduce((s, k) => s + (v.prefs[k] ?? base[k] ?? PREF_DEFAULT), 0) / keys.length;
    const fits = voices.map(fit);
    let best = -1;
    let margin = 0;
    fits.forEach((f, i) => {
      const others = fits.filter((_, j) => j !== i);
      const m = f - others.reduce((a, b) => a + b, 0) / others.length;
      if (m > margin) {
        margin = m;
        best = i;
      }
    });
    if (best < 0 || margin < 2) continue;
    // The day's most common category that this person rates highly.
    const counts = new Map<PrefKey, number>();
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
    const top = [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || (voices[best].prefs[b[0]] ?? 0) - (voices[best].prefs[a[0]] ?? 0),
    )[0][0];
    candidates.push({ day: day.day_number, voice: best, margin, theme: THEME[top] ?? "favourite" });
  }
  const out: Record<number, DayLeaning> = {};
  const used = new Map<number, number>();
  for (const c of candidates.sort((a, b) => b.margin - a.margin || a.day - b.day)) {
    if ((used.get(c.voice) ?? 0) >= perPerson) continue;
    used.set(c.voice, (used.get(c.voice) ?? 0) + 1);
    const v = voices[c.voice];
    out[c.day] = { userId: v.userId, name: v.name, theme: c.theme };
  }
  return out;
}

export interface VoteTally {
  up: number;
  down: number;
  /** The current user's vote: 1, -1 or 0. */
  mine: number;
}

export function tallyVotes(
  rows: { placeName: string; userId: string; value: number }[],
  me: string,
): Record<string, VoteTally> {
  const out: Record<string, VoteTally> = {};
  for (const r of rows) {
    const t = (out[r.placeName] ??= { up: 0, down: 0, mine: 0 });
    if (r.value > 0) t.up++;
    else if (r.value < 0) t.down++;
    if (r.userId === me) t.mine = r.value;
  }
  return out;
}

/** Net votes per place (up minus down), for planning. */
export function netVotes(rows: { placeName: string; value: number }[]): Map<string, number> {
  const net = new Map<string, number>();
  for (const r of rows) net.set(r.placeName, (net.get(r.placeName) ?? 0) + Math.sign(r.value));
  return net;
}

/** Places the group voted down overall (net below zero): left out of the next plan. */
export function votedOut(net: Map<string, number>): Set<string> {
  return new Set([...net].filter(([, n]) => n < 0).map(([name]) => name));
}
