import { describe, expect, it } from "vitest";
import {
  arrivingElsewhere,
  bestDateOptions,
  countryFit,
  flightEstimateUsd,
  googleFlightsUrl,
  groupTiming,
  heatmap,
  inSeasonShare,
  inviteExpiry,
  nextStage,
  normalizeRanges,
  personCost,
  rangesFromDays,
  setupProblem,
  shareMessage,
  tripMonths,
  voteState,
  adjustVotes,
  type PersonAvailability,
} from "./group-trip";

const H = 60 * 60 * 1000;

describe("steps", () => {
  it("goes dates → destination → preferences → plan", () => {
    expect(nextStage("dates")).toBe("destination");
    expect(nextStage("preferences")).toBe("plan");
    expect(nextStage("plan")).toBeNull();
  });

  it("checks the organizer's setup", () => {
    const ok = { windowStart: "2027-06-01", windowEnd: "2027-08-31", minDays: 5, maxDays: 7 };
    expect(setupProblem(ok, "2027-01-01")).toBeNull();
    expect(setupProblem(ok, "2027-06-02")).toMatch(/today or later/);
    expect(setupProblem({ ...ok, minDays: 8 }, "2027-01-01")).toMatch(/shortest first/);
    expect(setupProblem({ ...ok, windowEnd: "2027-06-03" }, "2027-01-01")).toMatch(/shorter than/);
  });
});

describe("invite links", () => {
  const made = new Date("2027-01-10T12:00:00Z");
  it("last 24 hours on ordinary trips", () => {
    expect(inviteExpiry(made, { isGroup: false, datesPickedAt: null }).getTime() - made.getTime()).toBe(24 * H);
  });
  it("last 7 days on group trips still gathering dates", () => {
    expect(inviteExpiry(made, { isGroup: true, datesPickedAt: null }).getTime() - made.getTime()).toBe(7 * 24 * H);
  });
  it("stop when the dates are picked, but never sooner than 24 hours", () => {
    const picked = new Date(made.getTime() + 3 * 24 * H);
    expect(inviteExpiry(made, { isGroup: true, datesPickedAt: picked })).toEqual(picked);
    const soon = new Date(made.getTime() + 2 * H);
    expect(inviteExpiry(made, { isGroup: true, datesPickedAt: soon }).getTime() - made.getTime()).toBe(24 * H);
  });
});

describe("availability", () => {
  const window = { start: "2027-06-01", end: "2027-06-30" };
  it("clips to the window and merges touching ranges", () => {
    expect(
      normalizeRanges(
        [
          { start: "2027-05-20", end: "2027-06-03" },
          { start: "2027-06-04", end: "2027-06-05" },
          { start: "2027-06-10", end: "2027-06-08" },
          { start: "2027-06-28", end: "2027-07-09" },
        ],
        window,
      ),
    ).toEqual([
      { start: "2027-06-01", end: "2027-06-05" },
      { start: "2027-06-28", end: "2027-06-30" },
    ]);
  });
  it("turns picked days into ranges", () => {
    expect(rangesFromDays(["2027-06-03", "2027-06-01", "2027-06-02", "2027-06-09"])).toEqual([
      { start: "2027-06-01", end: "2027-06-03" },
      { start: "2027-06-09", end: "2027-06-09" },
    ]);
  });
  it("counts who is free each day", () => {
    const heat = heatmap({ start: "2027-06-01", end: "2027-06-03" }, [
      { userId: "a", name: "A", ranges: [{ start: "2027-06-01", end: "2027-06-02" }] },
      { userId: "b", name: "B", ranges: [{ start: "2027-06-02", end: "2027-06-03" }] },
    ]);
    expect(heat.map((h) => h.free.length)).toEqual([1, 2, 1]);
  });
});

describe("bestDateOptions", () => {
  const setup = { windowStart: "2027-06-01", windowEnd: "2027-06-30", minDays: 5, maxDays: 7 };
  const people: PersonAvailability[] = [
    { userId: "sam", name: "Sam", ranges: [{ start: "2027-06-01", end: "2027-06-20" }] },
    { userId: "priya", name: "Priya", ranges: [{ start: "2027-06-08", end: "2027-06-30" }] },
    { userId: "lee", name: "Lee", ranges: [{ start: "2027-06-10", end: "2027-06-16" }, { start: "2027-06-24", end: "2027-06-30" }] },
    { userId: "kai", name: "Kai", ranges: [] },
  ];

  it("ranks by people who can make all of it, then longer, and never overlaps", () => {
    const opts = bestDateOptions({ ...setup, people });
    expect(opts[0]).toMatchObject({ start: "2027-06-10", end: "2027-06-16", days: 7 });
    expect(opts[0].canMake.sort()).toEqual(["lee", "priya", "sam"]);
    expect(opts[0].cantMake).toEqual([]);
    for (let i = 0; i < opts.length; i++)
      for (let j = i + 1; j < opts.length; j++) expect(opts[i].end < opts[j].start || opts[j].end < opts[i].start).toBe(true);
    // Second: Priya and Lee, 7 days at the end of the month.
    expect(opts[1]).toMatchObject({ start: "2027-06-24", end: "2027-06-30", days: 7 });
    expect(opts[1].cantMake).toEqual(["sam"]);
  });

  it("people who never answered don't count as can't-make", () => {
    const opts = bestDateOptions({ ...setup, people });
    expect(opts.every((o) => !o.cantMake.includes("kai") && !o.canMake.includes("kai"))).toBe(true);
  });

  it("ties on people go to the longer range", () => {
    const opts = bestDateOptions({
      ...setup,
      people: [{ userId: "a", name: "A", ranges: [{ start: "2027-06-01", end: "2027-06-05" }, { start: "2027-06-20", end: "2027-06-26" }] }],
    });
    expect(opts[0]).toMatchObject({ start: "2027-06-20", days: 7 });
    expect(opts[1]).toMatchObject({ start: "2027-06-01", days: 5 });
  });

  it("returns nothing until someone answers", () => {
    expect(bestDateOptions({ ...setup, people: [{ userId: "a", name: "A", ranges: [] }] })).toEqual([]);
  });
});

describe("voteState", () => {
  const now = new Date("2027-01-10T12:00:00Z");
  it("finds the leader", () => {
    const s = voteState([{ choice: "PT" }, { choice: "PT" }, { choice: "GR" }], null, now);
    expect(s).toMatchObject({ leader: "PT", tie: false, closed: false });
    expect(s.counts[0]).toEqual({ choice: "PT", votes: 2 });
  });
  it("has no leader on a tie, and closes on time", () => {
    const s = voteState([{ choice: "PT" }, { choice: "GR" }], new Date(now.getTime() - 1), now);
    expect(s).toMatchObject({ leader: null, tie: true, closed: true });
  });
});

describe("destination fit", () => {
  it("lights up countries in season with good weather", () => {
    expect(countryFit({ code: "PT", inSeason: 0.9, events: [], weather: { highC: 26, rain: 0.1 } }).level).toBe("suits");
    expect(countryFit({ code: "TH", inSeason: 0.2, events: [], weather: { highC: 33, rain: 0.7 } }).level).toBe("poor");
  });
  it("scores missing weather as neutral, festivals add", () => {
    const base = countryFit({ code: "IT", inSeason: 0.5, events: [] }).score;
    expect(countryFit({ code: "IT", inSeason: 0.5, events: ["Palio di Siena"] }).score).toBe(base + 8);
  });
  it("reads the trip's months and the season share", () => {
    expect(tripMonths({ start: "2027-06-28", end: "2027-07-03" }).sort()).toEqual([6, 7]);
    expect(inSeasonShare([{ best_months: [6] }, { best_months: [1] }, {}], [6, 7])).toBeCloseTo(2 / 3);
  });
});

describe("group timing", () => {
  const base = { arrivalTime: "Morning" as const, departureTime: "Evening" as const };
  it("starts group plans after the last arrival and ends them before the first departure", () => {
    const t = groupTiming(
      [
        { userId: "1", name: "Sam", arrivalTime: "Morning", departureTime: "Evening" },
        { userId: "2", name: "Priya", arrivalTime: "Evening", departureTime: "Morning" },
        { userId: "3", name: "Lee", arrivalTime: null, departureTime: null },
      ],
      base,
    );
    expect(t.arrivalTime).toBe("Evening");
    expect(t.departureTime).toBe("Morning");
    expect(t.early.map((e) => e.name)).toEqual(["Sam", "Lee"]);
    expect(t.late.map((e) => e.name)).toEqual(["Sam", "Lee"]);
    expect(t.lastIn).toEqual(["Priya"]);
    expect(t.firstOut).toEqual(["Priya"]);
  });
  it("keeps the trip's times with nobody's flights", () => {
    expect(groupTiming([], base)).toMatchObject({ arrivalTime: "Morning", departureTime: "Evening", early: [] });
  });
  it("flags people landing in another city, not another airport for the same city", () => {
    const cityOf = (c: string) => ({ FCO: "Rome", CIA: "Rome", MXP: "Milan" })[c] ?? null;
    const flagged = arrivingElsewhere(
      [
        { userId: "1", name: "Sam", arrivalTime: null, departureTime: null, arrivalAirport: "CIA" },
        { userId: "2", name: "Priya", arrivalTime: null, departureTime: null, arrivalAirport: "MXP" },
        { userId: "3", name: "Lee", arrivalTime: null, departureTime: null, arrivalAirport: "FCO" },
      ],
      "FCO",
      cityOf,
    );
    expect(flagged).toEqual([{ name: "Priya", airport: "MXP", city: "Milan" }]);
  });
});

describe("find flights link", () => {
  it("fills from, to and both dates", () => {
    const url = new URL(googleFlightsUrl({ from: "jfk", to: "FCO", depart: "2027-06-10", return: "2027-06-16" }));
    expect(url.origin + url.pathname).toBe("https://www.google.com/travel/flights");
    expect(url.searchParams.get("q")).toBe("Flights to FCO from JFK on 2027-06-10 through 2027-06-16");
  });
  it("fills only the destination when the home airport is missing", () => {
    expect(new URL(googleFlightsUrl({ from: "", to: "LIS", depart: "2027-06-10", return: "2027-06-16" })).searchParams.get("q")).toBe("Flights to LIS");
    expect(new URL(googleFlightsUrl({ to: null, toCity: "Lisbon", depart: "x", return: "y" })).searchParams.get("q")).toBe("Flights to Lisbon");
  });
});

describe("per-person cost", () => {
  it("adds the plan's per-person costs and the flight estimate", () => {
    expect(personCost([{ daily_total_cost_usd: 120.4 }, { daily_total_cost_usd: 99.7 }], 900)).toEqual({ tripUsd: 220, flightUsd: 900, totalUsd: 1120 });
    expect(personCost([{ daily_total_cost_usd: 100 }], null).totalUsd).toBe(100);
  });
  it("estimates a round trip from distance", () => {
    expect(flightEstimateUsd(6900)).toBe(1220);
  });
});

describe("share message", () => {
  it("names the step and the deadline", () => {
    expect(
      shareMessage({ stage: "dates", tripName: "Summer trip", link: "https://x/g/1", deadline: "2027-01-15", today: "2027-01-11" }),
    ).toBe("Add your dates for Summer trip by Friday: https://x/g/1");
  });
});

describe("adjustVotes", () => {
  const now = new Date("2027-01-01T00:00:00Z");
  it("adds and takes back a vote, re-ranking the leader", () => {
    // One person voting for two countries: both count.
    const s = voteState([{ choice: "PT" }, { choice: "GR" }, { choice: "PT" }], null, now);
    expect(s.leader).toBe("PT");
    const more = adjustVotes(s, "GR", 1);
    expect(more.tie).toBe(true);
    expect(more.leader).toBeNull();
    const back = adjustVotes(more, "PT", -1);
    expect(back.leader).toBe("GR");
    expect(back.counts).toEqual([
      { choice: "GR", votes: 2 },
      { choice: "PT", votes: 1 },
    ]);
  });
  it("drops a choice at zero and keeps closed", () => {
    const s = { ...voteState([{ choice: "JP" }], null, now), closed: true };
    const none = adjustVotes(s, "JP", -1);
    expect(none.counts).toEqual([]);
    expect(none.leader).toBeNull();
    expect(none.closed).toBe(true);
    expect(adjustVotes(none, "JP", -1).counts).toEqual([]);
  });
});
