import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS } from "./constants";
import { blendPrefs, cleanPersonal, dayLeanings, netVotes, tallyVotes, votedOut, type Voice } from "./group";
import { buildIcs, foldLine, icsText } from "./calendar";
import type { ItineraryDay } from "./itinerary/schema";

const base = { ...DEFAULT_PREFS };
const voice = (userId: string, prefs: Voice["prefs"]): Voice => ({ userId, name: userId, prefs });

describe("blendPrefs", () => {
  it("leaves the trip's sliders alone with nobody's own sliders", () => {
    expect(blendPrefs(base, [])).toEqual(base);
  });

  it("keeps one person's strong wish from being averaged away", () => {
    const out = blendPrefs(base, [voice("a", { beach: 10 }), voice("b", { beach: 2 }), voice("c", { beach: 3 })]);
    // mean 5, max 10 → 0.6 × 5 + 0.4 × 10 = 7
    expect(out.beach).toBe(7);
  });

  it("averages pace and keeps non-personal sliders from the trip", () => {
    const out = blendPrefs({ ...base, minCost: 9 }, [voice("a", { pace: 2 }), voice("b", { pace: 8 })]);
    expect(out.pace).toBe(5);
    expect(out.minCost).toBe(9);
  });

  it("cleans input to whole numbers 0–10 on personal keys only", () => {
    expect(cleanPersonal({ beach: 12.4, food: -3, minCost: 9, pace: 6.6, junk: 1 })).toEqual({ beach: 10, food: 0, pace: 7 });
  });
});

describe("dayLeanings", () => {
  const voices = [voice("Sam", { beach: 10, culture: 2 }), voice("Ana", { beach: 3, culture: 9 })];

  it("labels a day for the person it clearly suits", () => {
    const out = dayLeanings(
      [
        { day_number: 2, categories: ["beach", "beach", "food"] },
        { day_number: 3, categories: ["cultural", "cultural"] },
        { day_number: 4, categories: ["food"] },
      ],
      voices,
      base,
    );
    expect(out[2]).toMatchObject({ name: "Sam", theme: "beach" });
    expect(out[3]).toMatchObject({ name: "Ana", theme: "culture" });
    expect(out[4]).toBeUndefined();
  });

  it("caps how many days one person gets, keeping their strongest", () => {
    const days = Array.from({ length: 8 }, (_, i) => ({
      day_number: i + 1,
      categories: i === 5 ? ["cultural", "cultural", "cultural"] : ["cultural", "food"],
    }));
    const out = dayLeanings(days, voices, base);
    expect(Object.values(out).filter((l) => l.name === "Ana")).toHaveLength(2);
    expect(out[6]?.name).toBe("Ana");
  });

  it("labels nothing with one person", () => {
    expect(dayLeanings([{ day_number: 1, categories: ["beach"] }], [voices[0]], base)).toEqual({});
  });
});

describe("votes", () => {
  const rows = [
    { placeName: "Colosseum", userId: "a", value: 1 },
    { placeName: "Colosseum", userId: "b", value: 1 },
    { placeName: "Bar", userId: "a", value: -1 },
    { placeName: "Bar", userId: "c", value: -1 },
    { placeName: "Museum", userId: "a", value: 1 },
    { placeName: "Museum", userId: "b", value: -1 },
  ];

  it("tallies up, down and the user's own vote", () => {
    const t = tallyVotes(rows, "a");
    expect(t.Colosseum).toEqual({ up: 2, down: 0, mine: 1 });
    expect(t.Bar).toEqual({ up: 0, down: 2, mine: -1 });
  });

  it("drops only places with more downs than ups", () => {
    const net = netVotes(rows);
    expect(net.get("Museum")).toBe(0);
    expect([...votedOut(net)]).toEqual(["Bar"]);
  });
});

describe("calendar export", () => {
  const slot = (activity: string) => ({ activity, location: "Rome", duration_hours: 2, cost_usd: 0, tips: "" });
  const day = (n: number, date: string): ItineraryDay => ({
    day_number: n,
    date,
    country: "Italy",
    city: "Rome",
    day_theme: "Ancient Rome, forums; temples",
    morning: slot("Colosseum"),
    afternoon: slot("Roman Forum"),
    evening: slot("Dinner in Trastevere"),
    transport_from_previous: null,
    accommodation: { type: "hotel", name: "Hotel", area: "Monti", est_cost_per_night_usd: 100 },
    daily_total_cost_usd: 140,
    local_tip: "",
    event_highlight: null,
  });

  it("writes one all-day event per day with escaped text", () => {
    const ics = buildIcs({ tripId: "t1", title: "Italy", days: [day(1, "2027-05-10"), day(2, "2027-12-31")], now: new Date("2027-01-01T00:00:00Z") });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270510");
    expect(ics).toContain("DTEND;VALUE=DATE:20280101");
    expect(ics).toContain("SUMMARY:Day 1 · Rome: Ancient Rome\\, forums\\; temples");
    expect(ics).toContain("DTSTAMP:20270101T000000Z");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes and folds long lines without splitting characters", () => {
    expect(icsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    const folded = foldLine("DESCRIPTION:" + "é".repeat(100));
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe("DESCRIPTION:" + "é".repeat(100));
  });
});
