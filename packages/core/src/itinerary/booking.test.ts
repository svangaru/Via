import { describe, expect, it } from "vitest";
import { bookByLabel, bookByReminders, bookingIndex, bookingsForDay } from "./booking";
import type { ExperienceContext } from "../types";
import type { ItineraryDay } from "./schema";

const exp = (name: string, extra: Partial<ExperienceContext> = {}): ExperienceContext => ({
  id: name,
  name,
  city: "Milan",
  category: "cultural",
  cost_usd: 15,
  hours: 1,
  popularity: 9,
  lat: 0,
  lng: 0,
  description: "",
  ...extra,
});

const slot = (activity: string) => ({ activity, location: "Milan", duration_hours: 1, cost_usd: 0, tips: "" });

const day: ItineraryDay = {
  day_number: 2,
  date: "2026-06-21",
  country: "Italy",
  city: "Milan",
  day_theme: "",
  morning: slot("The Last Supper"),
  afternoon: slot("Navigli Aperitivo Crawl"),
  evening: slot("The Last Supper"),
  transport_from_previous: null,
  accommodation: { type: "hotel", name: "", area: "", est_cost_per_night_usd: 0 },
  daily_total_cost_usd: 0,
  local_tip: "",
  event_highlight: null,
};

describe("booking", () => {
  const index = bookingIndex([
    exp("The Last Supper", { requires_booking: true, book_ahead_days: 60, booking_url: "https://x" }),
    exp("Navigli Aperitivo Crawl"),
  ]);

  it("indexes only places that need booking", () => {
    expect(Object.keys(index)).toEqual(["The Last Supper"]);
  });

  it("computes the book-by date and de-duplicates repeated places", () => {
    const b = bookingsForDay(day, index);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ name: "The Last Supper", bookBy: "2026-04-22", url: "https://x" });
  });

  it("defaults to one day ahead when no lead time is set", () => {
    const i = bookingIndex([exp("The Last Supper", { requires_booking: true })]);
    expect(bookingsForDay(day, i)[0].bookBy).toBe("2026-06-20");
  });
});

describe("book-by reminders", () => {
  const index = bookingIndex([
    exp("The Last Supper", { requires_booking: true, book_ahead_days: 10 }),
    exp("Navigli Aperitivo Crawl", { requires_booking: true, book_ahead_days: 1 }),
  ]);
  // Day 2 is Jun 21: Last Supper book by Jun 11, aperitivo by Jun 20.

  it("shows places due within 14 days, soonest first", () => {
    const r = bookByReminders([day], index, "2026-06-01");
    expect(r.map((x) => [x.name, x.daysLeft])).toEqual([["The Last Supper", 10]]);
    const later = bookByReminders([day], index, "2026-06-10");
    expect(later.map((x) => [x.name, x.daysLeft])).toEqual([
      ["The Last Supper", 1],
      ["Navigli Aperitivo Crawl", 10],
    ]);
  });

  it("keeps overdue places while the day is ahead, drops past days", () => {
    expect(bookByReminders([day], index, "2026-06-15")[0]).toMatchObject({ name: "The Last Supper", daysLeft: -4 });
    expect(bookByReminders([day], index, "2026-06-22")).toEqual([]);
  });

  it("nothing far out", () => {
    expect(bookByReminders([day], index, "2026-05-01")).toEqual([]);
  });

  it("labels", () => {
    expect(bookByLabel(-2)).toMatch(/passed/);
    expect(bookByLabel(0)).toBe("Book today");
    expect(bookByLabel(1)).toBe("Book by tomorrow");
    expect(bookByLabel(6)).toBe("Book within 6 days");
  });
});
