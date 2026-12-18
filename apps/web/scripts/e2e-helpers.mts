/**
 * Shared bits for the phase 5.7 end-to-end scripts: checks, signed-in page and
 * API calls against a running dev server, and a throwaway trip with a
 * hand-built itinerary. Run the scripts from apps/web (see each script).
 */
import { prisma } from "@via/db/client";
import { addDays } from "@via/core/dates";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { TestUser } from "./e2e-auth.mts";

export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";

let failures = 0;
export const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
export const finish = () => {
  console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
  process.exit(failures ? 1 : 0);
};

const text = (html: string) =>
  html.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export async function page(u: TestUser | null, path: string, headers: Record<string, string> = {}) {
  const r = await fetch(`${BASE}${path}`, { headers: { ...(u ? { cookie: u.cookie } : {}), ...headers }, redirect: "manual" });
  return { status: r.status, location: r.headers.get("location"), html: text(await r.text()) };
}

export async function call(u: TestUser, method: string, path: string, body?: unknown) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { cookie: u.cookie, "Content-Type": "application/json", origin: BASE },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

const slot = (activity: string, city: string) => ({ activity, location: city, duration_hours: 2, cost_usd: 20, tips: "" });

export function makeDays(start: string, n: number, places: string[][], city = "Rome", weather?: (i: number) => string | undefined): ItineraryDay[] {
  return Array.from({ length: n }, (_, i) => ({
    day_number: i + 1,
    date: addDays(start, i),
    country: "Italy",
    city,
    day_theme: "e2e",
    morning: slot(places[i]?.[0] ?? "Free time in the morning", city),
    afternoon: slot(places[i]?.[1] ?? "Free time in the afternoon", city),
    evening: slot(places[i]?.[2] ?? "Free time in the evening", city),
    transport_from_previous: null,
    accommodation: { type: "hotel", name: "", area: "", est_cost_per_night_usd: 0 },
    daily_total_cost_usd: 100,
    local_tip: "",
    event_highlight: null,
    ...(weather?.(i) ? { weather_note: weather(i) } : {}),
  }));
}

/** A trip with one itinerary version, starting `start`. Members: [user, role]. */
export async function makeTrip(params: {
  owner: TestUser;
  members?: [TestUser, "editor" | "viewer"][];
  start: string;
  days: ItineraryDay[];
  group?: boolean;
  name?: string;
  zone?: string;
}) {
  const { owner, members = [], start, days, group = false } = params;
  const end = addDays(start, days.length - 1);
  const trip = await prisma.trip.create({
    data: {
      createdBy: owner.id,
      tripName: params.name ?? "E2E Rome",
      startDate: new Date(start),
      endDate: new Date(end),
      startCity: days[0]?.city ?? "Rome",
      startCountry: "IT",
      endCity: days[0]?.city ?? "Rome",
      endCountry: "IT",
      countries: ["IT"],
      status: "planning",
      isCollaborative: members.length > 0,
      ...(group ? { groupStage: "plan", windowStart: new Date(start), windowEnd: new Date(end), minDays: days.length, maxDays: days.length, datesPickedAt: new Date() } : {}),
      preferences: { create: {} },
      collaborators: { create: members.map(([u, role]) => ({ userId: u.id, role })) },
    },
  });
  const itinerary = await addVersion(trip.id, days, params.zone);
  return { trip, itineraryId: itinerary };
}

export async function addVersion(tripId: string, days: ItineraryDay[], zone = "Europe/Rome", source = "mock"): Promise<string> {
  const ser = (v: unknown) => JSON.stringify(v);
  await prisma.itinerary.updateMany({ where: { tripId }, data: { isActive: false } });
  const it = await prisma.itinerary.create({
    data: {
      tripId,
      modelVersion: "e2e",
      generationSource: source,
      rawPrompt: "",
      rawResponse: "",
      isActive: true,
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
          accommodationNotes: ser(d.accommodation),
          weatherNote: d.weather_note ?? null,
          estimatedCostUsd: d.daily_total_cost_usd,
          timezone: zone,
        })),
      },
    },
    select: { id: true },
  });
  return it.id;
}
