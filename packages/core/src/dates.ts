/**
 * Date helpers. Dates travel as ISO `YYYY-MM-DD` strings over the wire and are
 * stored as Postgres DATE. We never do Date math during render — only here.
 */

/** Format an ISO date string for display, e.g. "Sat, Jun 20". */
export function formatDate(iso: string): string {
  return new Date(iso + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Add `n` days to an ISO date string, returning a new ISO date string. */
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Inclusive day count between two ISO date strings. */
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000) + 1;
}

/** True if ISO date `d` falls within [start, end] inclusive. */
export function dateOverlaps(d: string, start: string, end: string): boolean {
  return d >= start && d <= end;
}

/**
 * Today's date as `YYYY-MM-DD` in the runtime's own time zone (the traveler's,
 * when called in the browser). Not UTC: late evening in the US is still today.
 */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Convert a JS Date (from Prisma DATE) to an ISO `YYYY-MM-DD` string. */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Short label for an IANA zone on a given date, e.g. "Rome time (GMT+2)".
 * The date matters because of daylight saving.
 */
export function formatZone(timeZone: string, iso: string): string {
  try {
    const offset =
      new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
        .formatToParts(new Date(iso + "T12:00:00Z"))
        .find((p) => p.type === "timeZoneName")?.value ?? "";
    const city = timeZone.split("/").pop()?.replace(/_/g, " ") ?? timeZone;
    return offset ? `${city} time (${offset})` : `${city} time`;
  } catch {
    return timeZone;
  }
}

/** Formats an instant (ISO with offset) as wall-clock time in `timeZone`, e.g. "Jun 24, 9:00 PM". */
export function formatLocalDateTime(instant: string, timeZone: string): string {
  try {
    return new Date(instant).toLocaleString("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return instant;
  }
}

/** Today's date as `YYYY-MM-DD` in an IANA zone (UTC when the zone is unknown). */
export function todayInZone(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * The trip day that is "today" (phase 5.7, the Today view): the day whose date
 * is today in that day's own zone. Null before the trip and after it ends.
 */
export function todayDay<D extends { day_number: number; date: string }>(
  days: D[],
  timezones: Record<number, string>,
  now: Date = new Date(),
): D | null {
  return days.find((d) => d.date === todayInZone(timezones[d.day_number] ?? "UTC", now)) ?? null;
}
