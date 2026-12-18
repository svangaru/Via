/**
 * End-to-end check of group weather-swap decisions and book-by reminders
 * (phase 5, Dec 18, 2026), against a running dev server and the shared DB.
 * Throwaway owner, editor, viewer and outsider; a group trip in Florence
 * starting in 3 days with rain on two days that have outdoor places, and a
 * place that needs booking. Everything is deleted at the end.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-weather-bookby.mts
 */
import { prisma } from "@via/db/client";
import { cachedGroundingContext } from "@via/integrations/cache";
import { addDays } from "@via/core/dates";
import { RAIN_PHRASE, suggestSwap } from "@via/core/weather-swap";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import { createTestUser, deleteTestUser, type TestUser } from "./e2e-auth.mts";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const text = (html: string) =>
  html.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const page = async (u: TestUser, path: string) => {
  const r = await fetch(`${BASE}${path}`, { headers: { cookie: u.cookie }, redirect: "manual" });
  return { status: r.status, html: text(await r.text()) };
};
const post = async (u: TestUser, path: string, body: unknown) => {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { cookie: u.cookie, "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, unknown> };
};

const today = new Date().toISOString().slice(0, 10);
const start = addDays(today, 3);
const { experiences } = await cachedGroundingContext(["IT"], start, addDays(start, 2));
const florence = experiences.filter((e) => e.city === "Florence");
const slot = (name: string) => {
  const e = florence.find((x) => x.name === name)!;
  return { activity: e.name, location: e.city, duration_hours: e.hours, cost_usd: e.cost_usd, tips: "" };
};
const filler = { activity: "Dinner in the Oltrarno", location: "Florence", duration_hours: 2, cost_usd: 40, tips: "" };
const mkDay = (n: number, morning: ReturnType<typeof slot>, rain: boolean): ItineraryDay => ({
  day_number: n,
  date: addDays(start, n - 1),
  country: "Italy",
  city: "Florence",
  day_theme: "e2e",
  morning,
  afternoon: filler,
  evening: filler,
  transport_from_previous: null,
  accommodation: { type: "hotel", name: "", area: "", est_cost_per_night_usd: 0 },
  daily_total_cost_usd: 100,
  local_tip: "",
  event_highlight: null,
  ...(rain ? { weather_note: `Showers, 14°C. ${RAIN_PHRASE}.` } : {}),
});

// Two outdoor places that get a swap, and one place that needs booking soon.
const outdoor = florence.filter((e) => e.setting === "outdoor").map((e) => e.name);
const booked = florence.find((e) => e.requires_booking && (e.book_ahead_days ?? 1) >= 1 && e.setting !== "outdoor");
const swappable = outdoor.filter((name) => suggestSwap(mkDay(1, slot(name), true), experiences, new Set([name, booked?.name ?? ""])));
if (swappable.length < 2 || !booked) throw new Error(`Florence data not suitable: ${swappable.length} swappable, booking place ${booked?.name}`);
const [outA, outB] = swappable;
const days = [mkDay(1, slot(outA), true), mkDay(2, slot(booked.name), false), mkDay(3, slot(outB), true)];
const swapA = suggestSwap(days[0], experiences, new Set(days.flatMap((d) => [d.morning.activity])))!;

const users: TestUser[] = [];
try {
  const [owner, editor, viewer, outsider] = await Promise.all(
    ["Olivia Owner", "Eddie Editor", "Vera Viewer", "Otto Outsider"].map((n) => createTestUser(n)),
  );
  users.push(owner, editor, viewer, outsider);
  const trip = await prisma.trip.create({
    data: {
      createdBy: owner.id,
      tripName: "E2E Florence weekend",
      startDate: new Date(start),
      endDate: new Date(addDays(start, 2)),
      startCity: "Florence",
      startCountry: "IT",
      endCity: "Florence",
      endCountry: "IT",
      countries: ["IT"],
      // Book-by reminders are for confirmed trips (phase 5.7).
      status: "confirmed",
      isCollaborative: true,
      groupStage: "plan",
      windowStart: new Date(start),
      windowEnd: new Date(addDays(start, 10)),
      minDays: 3,
      maxDays: 3,
      datesPickedAt: new Date(),
      collaborators: { create: [{ userId: editor.id, role: "editor" }, { userId: viewer.id, role: "viewer" }] },
    },
  });
  const ser = (v: unknown) => JSON.stringify(v);
  await prisma.itinerary.create({
    data: {
      tripId: trip.id,
      modelVersion: "e2e",
      generationSource: "mock",
      rawPrompt: "",
      rawResponse: "",
      days: {
        create: days.map((d) => ({
          dayNumber: d.day_number,
          date: new Date(d.date),
          countryCode: "IT",
          city: d.city,
          dayTheme: d.day_theme,
          morningActivity: ser(d.morning),
          afternoonActivity: ser(d.afternoon),
          eveningActivity: ser(d.evening),
          weatherNote: d.weather_note ?? null,
          estimatedCostUsd: d.daily_total_cost_usd,
          timezone: "Europe/Rome",
        })),
      },
    },
  });
  const tripPath = `/trip/${trip.id}`;
  const swapPath = `/api/trips/${trip.id}/swap`;

  // Everyone on the trip sees the suggestion; only editors get the buttons.
  const vTrip = await page(viewer, tripPath);
  check(vTrip.status === 200, `viewer trip page 200 (got ${vTrip.status})`);
  check(vTrip.html.includes(`Swap ${outA} for ${swapA.to}`), "viewer sees the weather swap");
  check(vTrip.html.includes("An editor can swap it or keep the plan"), "viewer is told an editor decides");
  check(!vTrip.html.includes(">Keep plan<"), "viewer has no Keep plan button");
  check(vTrip.html.includes("Book soon") && vTrip.html.includes(booked.name), `viewer sees book-by reminder for ${booked.name}`);
  const eTrip = await page(editor, tripPath);
  check(eTrip.html.includes(">Keep plan<") && eTrip.html.includes(`Swap ${outA} for ${swapA.to}`), "editor sees the swap with Keep plan");

  const vGroup = await page(viewer, `/group/${trip.id}`);
  check(vGroup.status === 200, `viewer group page 200 (got ${vGroup.status})`);
  check(vGroup.html.includes(`Via suggests ${swapA.to} instead of ${outA}`), "group page shows the swap");
  check(vGroup.html.includes("Book soon") && vGroup.html.includes(booked.name), "group page shows the book-by reminder");

  // Who may decide.
  const out = await post(outsider, swapPath, { dayNumber: 1, slot: swapA.slot, to: swapA.to, decision: "keep" });
  check(out.status === 404, `outsider can't decide (got ${out.status})`);
  const vKeep = await post(viewer, swapPath, { dayNumber: 1, slot: swapA.slot, to: swapA.to, decision: "keep" });
  check(vKeep.status === 403, `viewer can't decide (got ${vKeep.status})`);

  // Editor keeps the plan on day 1: gone for everyone, in the feed.
  const keep = await post(editor, swapPath, { dayNumber: 1, slot: swapA.slot, to: swapA.to, decision: "keep" });
  check(keep.status === 200 && keep.json.kept === true, `editor keeps the plan (got ${keep.status} ${JSON.stringify(keep.json)})`);
  const again = await post(owner, swapPath, { dayNumber: 1, slot: swapA.slot, to: swapA.to, decision: "accept" });
  check(again.status === 409, `a kept swap can't then be accepted (got ${again.status})`);
  const vTrip2 = await page(viewer, tripPath);
  check(!vTrip2.html.includes(`Swap ${outA} for`), "kept swap no longer shows for the viewer");
  const versionsBefore = await prisma.itinerary.count({ where: { tripId: trip.id } });

  // Owner accepts day 3's swap: new version, in the feed.
  const swapB = suggestSwap(days[2], experiences, new Set(days.map((d) => d.morning.activity)))!;
  const acc = await post(owner, swapPath, { dayNumber: 3, slot: swapB.slot, to: swapB.to, decision: "accept" });
  check(acc.status === 200 && !!acc.json.day, `owner accepts day 3 swap (got ${acc.status})`);
  check((await prisma.itinerary.count({ where: { tripId: trip.id } })) === versionsBefore + 1, "accepting made a new version");
  const answers = (await prisma.weatherSwapDecision.findMany({ where: { tripId: trip.id }, orderBy: { createdAt: "asc" } })).map((a) => `${a.decision}:${a.dayNumber}`);
  check(answers.join(",") === "keep:1,accept:3", `weather_swap_decisions rows (${answers.join(", ")})`);
  const feed = await page(viewer, `/group/${trip.id}`);
  check(feed.html.includes("Eddie kept the plan despite the weather") || feed.html.includes("Eddie Editor kept the plan despite the weather"), "feed: kept the plan");
  check(feed.html.includes("swapped a place for the weather"), "feed: swapped");
  check(!feed.html.includes("Via suggests"), "no swaps left on the group page");
} finally {
  for (const u of users) await deleteTestUser(u.id); // cascades to the trip and everything on it
  await prisma.$disconnect();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
