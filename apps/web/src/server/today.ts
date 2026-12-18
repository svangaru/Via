import { todayDay } from "@via/core/dates";
import { bookingIndex } from "@via/core/itinerary/booking";
import type { ItineraryDay, SlotAlternate } from "@via/core/itinerary/schema";
import type { ExperienceContext } from "@via/core/types";
import { foodNearby, isFreeTime, localMinutes, slotNow, SLOT_WINDOWS, SLOTS, type NearbyFood, type SlotName } from "@via/ml/flex";

/**
 * Everything the Today view (phase 5.7) shows, worked out on the server so it
 * comes with the page and still reads with no signal: today's slots, the
 * weather, backups, the next booking, how to get to the next stop and food
 * nearby. "Now" is judged in the day's own zone.
 */
export interface TodaySlot {
  slot: SlotName;
  activity: string;
  tips: string;
  hours: number;
  costUsd: number;
  skipped: boolean;
  free: boolean;
  /** done | now | later, by the slot windows in the day's zone. */
  state: "done" | "now" | "later";
  /** An outdoor or mixed place (offered to "Raining"). */
  outdoor: boolean;
  backups: SlotAlternate[];
  directions: string | null;
}

export interface TodayModel {
  dayNumber: number;
  date: string;
  city: string;
  theme: string;
  zone: string;
  weather: string | null;
  slots: TodaySlot[];
  stay: { name: string; area: string } | null;
  nextBooking: { name: string; dayNumber: number; slot: SlotName; url: string | null; notes: string | null } | null;
  nextStop:
    | { kind: "place"; slot: SlotName; name: string; directions: string | null }
    | { kind: "travel"; toCity: string; mode: string; duration: string; note: string }
    | null;
  food: (NearbyFood & { directions: string })[];
  /** It's past the day's last slot window. */
  over: boolean;
}

const directionsTo = (p: { lat: number; lng: number } | undefined) =>
  p ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking` : null;

export function buildToday(params: {
  days: ItineraryDay[];
  timezones: Record<number, string>;
  experiences: ExperienceContext[];
  now?: Date;
}): TodayModel | null {
  const { days, timezones, experiences, now = new Date() } = params;
  const day = todayDay(days, timezones, now);
  if (!day) return null;
  const zone = timezones[day.day_number] ?? "UTC";
  const minutes = localMinutes(now, zone);
  const { current } = slotNow(minutes);
  const catalog = new Map(experiences.map((e) => [e.name, e]));
  const booking = bookingIndex(experiences);

  const stateOf = (s: SlotName): TodaySlot["state"] =>
    s === current ? "now" : minutes >= SLOT_WINDOWS[s][1] ? "done" : "later";
  const slots: TodaySlot[] = SLOTS.map((s) => {
    const content = day[s];
    const place = catalog.get(content.activity);
    return {
      slot: s,
      activity: content.activity,
      tips: content.tips,
      hours: content.duration_hours,
      costUsd: content.cost_usd,
      skipped: !!content.skipped,
      free: isFreeTime(content),
      state: stateOf(s),
      outdoor: place?.setting === "outdoor" || place?.setting === "mixed",
      backups: day.alternates?.[s] ?? [],
      directions: directionsTo(place),
    };
  });

  // Next stop: the next slot still ahead today with a real place; after the
  // last one, tomorrow's journey if the city changes.
  const ahead = slots.filter((s) => s.state !== "done" && !s.skipped && !s.free && s.state !== "now");
  const nextSlot = ahead[0] ?? null;
  const tomorrow = days.find((d) => d.day_number === day.day_number + 1);
  const nextStop: TodayModel["nextStop"] = nextSlot
    ? { kind: "place", slot: nextSlot.slot, name: nextSlot.activity, directions: nextSlot.directions }
    : tomorrow && tomorrow.city !== day.city && tomorrow.transport_from_previous
      ? {
          kind: "travel",
          toCity: tomorrow.city,
          mode: tomorrow.transport_from_previous.mode,
          duration: tomorrow.transport_from_previous.duration,
          note: tomorrow.transport_from_previous.booking_note,
        }
      : null;

  // The next place that needs booking, from now on.
  let nextBooking: TodayModel["nextBooking"] = null;
  outer: for (const d of days) {
    if (d.day_number < day.day_number) continue;
    for (const s of SLOTS) {
      if (d.day_number === day.day_number && stateOf(s) === "done") continue;
      const info = booking[d[s].activity];
      if (info && !d[s].skipped) {
        nextBooking = { name: d[s].activity, dayNumber: d.day_number, slot: s, url: info.url, notes: info.notes };
        break outer;
      }
    }
  }

  // Food near where they are (the slot under way), else where they're going.
  const here =
    catalog.get(day[current ?? nextSlot?.slot ?? "morning"].activity) ?? experiences.find((e) => e.city === day.city) ?? null;
  const food = here
    ? foodNearby({ near: here, catalog: experiences }).map((f) => ({ ...f, directions: directionsTo(f)! }))
    : [];

  return {
    dayNumber: day.day_number,
    date: day.date,
    city: day.city,
    theme: day.day_theme,
    zone,
    weather: day.weather_note ?? null,
    slots,
    stay: day.accommodation.name ? { name: day.accommodation.name, area: day.accommodation.area } : null,
    nextBooking,
    nextStop,
    food,
    over: minutes >= SLOT_WINDOWS.evening[1],
  };
}
