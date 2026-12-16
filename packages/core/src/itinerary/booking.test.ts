import { describe, expect, it } from "vitest";
import { bookingIndex, bookingsForDay } from "./booking";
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
