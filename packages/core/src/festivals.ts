import { addDays } from "./dates";

/**
 * The festival calendar: recurring festivals described by a date rule, so the
 * seed can write this year's and next year's dates without anyone editing
 * dates by hand each year. Ticketmaster (deferred) will add one-off concerts
 * and shows on top. Rules:
 *
 *  - fixed: the same calendar dates every year (San Fermín, Songkran).
 *  - easter: days from Easter Sunday, Western or Orthodox (Carnival, Holy Week).
 *  - nthWeekday: the nth (or last, n = -1) weekday of a month, optionally
 *    shifted (La Tomatina, the Saturday before Venice's Redentore Sunday).
 *  - dates: explicit dates per year, for lunar or announced festivals; years
 *    without an entry are skipped.
 *
 * `confirmed: false` marks dates that are estimates until the organizers
 * announce them. Those are shown as "dates to confirm".
 */

export type DateRule =
  | { kind: "fixed"; start: string; end?: string }
  | { kind: "easter"; calendar?: "western" | "orthodox"; from: number; to: number }
  | {
      kind: "nthWeekday";
      month: number;
      /** 0 = Sunday. */
      weekday: number;
      /** 1–5, or -1 for the last. */
      n: number;
      /** Days from that weekday to the start (-1 = the day before). */
      offset?: number;
      days?: number;
    }
  | { kind: "dates"; byYear: Record<number, [string, string]> };

export interface Festival {
  name: string;
  /** A seeded city (COUNTRY_CITIES), so the planner can place it on a day. */
  city: string;
  category: "festival" | "music" | "religious" | "sport" | "food" | "film" | "arts";
  /** One or two sentences, no semicolons. */
  desc: string;
  /** Typical cost per person in USD (0 when free to watch). */
  cost: number;
  rule: DateRule;
  /** False when the dates are an estimate. Defaults to true. */
  confirmed?: boolean;
}

export interface Occurrence {
  start: string;
  end: string;
}

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** Easter Sunday as an ISO date (Gregorian dates for both churches, 1900–2099). */
export function easterSunday(year: number, calendar: "western" | "orthodox" = "western"): string {
  if (calendar === "orthodox") {
    // Meeus' Julian algorithm, then +13 days to the Gregorian calendar.
    const a = year % 4;
    const b = year % 7;
    const c = year % 19;
    const d = (19 * c + 15) % 30;
    const e = (2 * a + 4 * b - d + 34) % 7;
    const month = Math.floor((d + e + 114) / 31);
    const day = ((d + e + 114) % 31) + 1;
    return addDays(iso(year, month, day), 13);
  }
  // Anonymous Gregorian algorithm.
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day);
}

/** The nth weekday (0 = Sunday) of a month; n = -1 for the last one. */
export function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    return iso(year, month, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const last = new Date(Date.UTC(year, month - 1, lastDay)).getUTCDay();
  return iso(year, month, lastDay - ((last - weekday + 7) % 7));
}

/** The festival's dates in a given year (by start date), or null if unknown. */
export function occurrence(rule: DateRule, year: number): Occurrence | null {
  switch (rule.kind) {
    case "fixed": {
      const start = `${year}-${rule.start}`;
      const endMd = rule.end ?? rule.start;
      // An end before the start runs into the next year (New Year's Eve parties).
      const end = endMd < rule.start ? `${year + 1}-${endMd}` : `${year}-${endMd}`;
      return { start, end };
    }
    case "easter": {
      const easter = easterSunday(year, rule.calendar);
      return { start: addDays(easter, rule.from), end: addDays(easter, rule.to) };
    }
    case "nthWeekday": {
      const start = addDays(nthWeekday(year, rule.month, rule.weekday, rule.n), rule.offset ?? 0);
      return { start, end: addDays(start, (rule.days ?? 1) - 1) };
    }
    case "dates": {
      const d = rule.byYear[year];
      return d ? { start: d[0], end: d[1] } : null;
    }
  }
}

/** Occurrences that haven't ended yet, this year and the next `years - 1`. */
export function upcomingOccurrences(rule: DateRule, today: string, years = 2): Occurrence[] {
  const first = Number(today.slice(0, 4));
  const out: Occurrence[] = [];
  for (let y = first; y < first + years; y++) {
    const o = occurrence(rule, y);
    if (o && o.end >= today) out.push(o);
  }
  return out;
}
