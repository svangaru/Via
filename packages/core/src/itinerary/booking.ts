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
