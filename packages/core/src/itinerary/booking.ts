import { addDays } from "../dates";
import type { ExperienceContext } from "../types";
import type { ItineraryDay } from "./schema";

/** What the trip view needs to show a "book by" line for one place. */
export interface BookingInfo {
  aheadDays: number;
  url: string | null;
  notes: string | null;
}

export interface DayBooking extends BookingInfo {
  name: string;
  /** ISO date: the day's date minus the place's book-ahead days. */
  bookBy: string;
}

/** Booking info for every grounding experience that needs booking, by name. */
export function bookingIndex(experiences: ExperienceContext[]): Record<string, BookingInfo> {
  const index: Record<string, BookingInfo> = {};
  for (const e of experiences) {
    if (!e.requires_booking) continue;
    index[e.name] = {
      aheadDays: e.book_ahead_days ?? 1,
      url: e.booking_url ?? null,
      notes: e.booking_notes ?? null,
    };
  }
  return index;
}

/**
 * Places in a day that need booking ahead, matched by activity name (the same
 * way persisted days link to experiences), each with its "book by" date.
 */
export function bookingsForDay(day: ItineraryDay, index: Record<string, BookingInfo>): DayBooking[] {
  const seen = new Set<string>();
  const out: DayBooking[] = [];
  for (const slot of [day.morning, day.afternoon, day.evening]) {
    const info = index[slot.activity];
    if (!info || seen.has(slot.activity)) continue;
    seen.add(slot.activity);
    out.push({ ...info, name: slot.activity, bookBy: addDays(day.date, -info.aheadDays) });
  }
  return out;
}

/** A place to book soon, for the in-app reminders on the trip and group pages. */
export interface BookByReminder extends DayBooking {
  dayNumber: number;
  /** Days from today to the book-by date; negative = past it (the day itself is still ahead). */
  daysLeft: number;
}

/** How far ahead book-by reminders show (decided Dec 18, 2026). */
export const BOOK_BY_WINDOW_DAYS = 14;

const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * Places whose book-by date is within the next `window` days (or already
 * past, while the day itself is still ahead), soonest first.
 */
export function bookByReminders(
  days: ItineraryDay[],
  index: Record<string, BookingInfo>,
  today: string,
  window = BOOK_BY_WINDOW_DAYS,
): BookByReminder[] {
  const out: BookByReminder[] = [];
  for (const d of days) {
    if (d.date < today) continue;
    for (const b of bookingsForDay(d, index)) {
      const daysLeft = dayDiff(today, b.bookBy);
      if (daysLeft <= window) out.push({ ...b, dayNumber: d.day_number, daysLeft });
    }
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.dayNumber - b.dayNumber);
}

/** "Book today", "Book by tomorrow", "Book within 5 days" or "Book now (date passed)". */
export function bookByLabel(daysLeft: number): string {
  if (daysLeft < 0) return "Book now (the book-by date has passed)";
  if (daysLeft === 0) return "Book today";
  if (daysLeft === 1) return "Book by tomorrow";
  return `Book within ${daysLeft} days`;
}
