/**
 * One-time matching of seeded places to Google place IDs (Places API New).
 *
 * Google's policies let us store place IDs indefinitely, but no other Places
 * content (hours, names, ratings...): those must be fetched fresh when needed.
 * So this stores only `google_place_id`. The name and location fetched to check
 * each match are used here and thrown away.
 *
 * Cost: Text Search with only `places.id` is "Essentials (IDs Only)", free with
 * no cap. The check is Place Details with displayName + location ("Pro", 5,000
 * free a month). Capped at MAX_DETAILS calls a run.
 *
 *   Dry run (no DB writes):  pnpm --filter @via/db places:match <out.json>
 *   Write the good matches:  pnpm --filter @via/db places:match --write <out.json>
 *
 * Only places without a place ID are searched, so re-runs cost nothing extra.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient(
  process.env.DIRECT_URL ? { datasources: { db: { url: process.env.DIRECT_URL } } } : undefined,
);

const API = "https://places.googleapis.com/v1";
const MAX_DETAILS = 1_000;
const CONCURRENCY = 5;
/**
 * Only venues whose opening hours matter: museums, sites, temples, spas.
 * Beaches, hikes, viewpoints and tours have no useful hours (and often no
 * single Google place, so they'd match a random business).
 */
const HOURS_CATEGORIES = ["cultural", "spiritual", "wellness"];
/** Within this distance of our coordinates a match is accepted. */
const OK_KM = 3;
/** Up to this distance it's listed for a manual look, beyond it rejected. */
const CHECK_KM = 15;

interface Row {
  id: string;
  country: string;
  name: string;
  city: string;
  placeId: string | null;
  googleName: string | null;
  km: number | null;
  nameMatch: number | null;
  status: "ok" | "check" | "reject" | "none" | "error";
  note?: string;
}

function key(): string {
  const k = process.env.GOOGLE_PLACES_API_KEY;
  if (!k) throw new Error("GOOGLE_PLACES_API_KEY is not set");
  return k;
}

async function google<T>(path: string, fieldMask: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "X-Goog-Api-Key": key(), "X-Goog-FieldMask": fieldMask, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Share of our name's words found in Google's name (accents and case ignored). */
function nameMatch(ours: string, theirs: string): number {
  const words = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const mine = words(ours);
  const other = new Set(words(theirs));
  return mine.length ? mine.filter((w) => other.has(w)).length / mine.length : 0;
}

async function match(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error("Usage: places:match <out.json>  |  places:match --write <out.json>");

  const places = await prisma.countryExperience.findMany({
    where: {
      googlePlaceId: null,
      OR: [{ category: { in: HOURS_CATEGORIES } }, { category: "city", setting: "indoor" }],
    },
    select: { id: true, name: true, locationCity: true, locationLat: true, locationLng: true, country: { select: { code: true } } },
    orderBy: [{ locationCity: "asc" }, { name: "asc" }],
    // MATCH_LIMIT=10 for a trial run.
    ...(process.env.MATCH_LIMIT ? { take: Number(process.env.MATCH_LIMIT) } : {}),
  });
  console.log(`${places.length} places without a Google place ID`);

  let details = 0;
  const rows: Row[] = [];
  for (let i = 0; i < places.length; i += CONCURRENCY) {
    const batch = await Promise.all(
      places.slice(i, i + CONCURRENCY).map(async (p): Promise<Row> => {
        const base = { id: p.id, country: p.country.code, name: p.name, city: p.locationCity };
        const ours = { lat: Number(p.locationLat), lng: Number(p.locationLng) };
        try {
          const found = await google<{ places?: { id: string }[] }>("places:searchText", "places.id", {
            textQuery: `${p.name}, ${p.locationCity}`,
            locationBias: { circle: { center: { latitude: ours.lat, longitude: ours.lng }, radius: 5000 } },
            pageSize: 1,
          });
          const placeId = found.places?.[0]?.id;
          if (!placeId) return { ...base, placeId: null, googleName: null, km: null, nameMatch: null, status: "none" };
          if (++details > MAX_DETAILS) throw new Error("details cap reached, stopping before the free tier runs out");
          const d = await google<{ displayName?: { text: string }; location?: { latitude: number; longitude: number } }>(
            `places/${placeId}`,
            "displayName,location",
          );
          const dist = d.location ? km(ours, { lat: d.location.latitude, lng: d.location.longitude }) : Infinity;
          const nm = nameMatch(p.name, d.displayName?.text ?? "");
          const status =
            (dist <= OK_KM && nm >= 0.5) || (dist <= 10 && nm >= 0.99) ? "ok" : dist <= CHECK_KM ? "check" : "reject";
          return { ...base, placeId, googleName: d.displayName?.text ?? null, km: Math.round(dist * 10) / 10, nameMatch: Math.round(nm * 100) / 100, status };
        } catch (err) {
          return { ...base, placeId: null, googleName: null, km: null, nameMatch: null, status: "error", note: err instanceof Error ? err.message : String(err) };
        }
      }),
    );
    rows.push(...batch);
    process.stdout.write(`\r${rows.length}/${places.length}`);
    if (batch.some((r) => r.note?.includes("cap reached"))) break;
  }

  writeFileSync(out, JSON.stringify(rows, null, 2));
  const count = (s: Row["status"]) => rows.filter((r) => r.status === s).length;
  console.log(`\nok ${count("ok")}, check ${count("check")}, reject ${count("reject")}, none ${count("none")}, error ${count("error")}. Details calls: ${details}. Wrote ${out}`);
}

/** Stores place IDs for rows marked ok (edit a row's status to "ok" to accept it). */
async function write(file: string): Promise<void> {
  const rows = (JSON.parse(readFileSync(file, "utf8")) as Row[]).filter((r) => r.status === "ok" && r.placeId);
  for (let i = 0; i < rows.length; i += 100) {
    await prisma.$transaction(
      rows.slice(i, i + 100).map((r) =>
        prisma.countryExperience.updateMany({ where: { id: r.id }, data: { googlePlaceId: r.placeId } }),
      ),
    );
  }
  console.log(`Stored ${rows.length} Google place IDs`);
}

const run = process.argv[2] === "--write" ? write(process.argv[3]) : match();
run
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
