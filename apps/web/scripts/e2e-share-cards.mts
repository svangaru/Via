/**
 * End-to-end check of the link-preview images (phase 5, Dec 18, 2026).
 * Creates a throwaway user and trip in the shared DB, fetches the Open Graph
 * image and tags for a live invite, an expired invite, a group invite still
 * gathering dates, a dead link and a share link from a running dev server,
 * then deletes everything it made.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-share-cards.mts [outDir]
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@via/db/client";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? null;
const hex = () => randomBytes(16).toString("hex");
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

function pngSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function checkLink(name: string, path: string, expectInHtml: string[], expectNotInHtml: string[] = []) {
  const page = await fetch(`${BASE}${path}`, { redirect: "manual" });
  const full = await page.text();
  // Only the <title> and <meta> tags: the page body may show more (e.g. the owner's full name to signed-in visitors).
  const html = (full.match(/<title>[^<]*<\/title>|<meta [^>]*>/g) ?? []).join("\n");
  check(page.status === 200, `${name}: page 200 (got ${page.status})`);
  const og = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  check(!!og, `${name}: og:image tag`);
  check(/<meta name="twitter:card" content="summary_large_image"/.test(html), `${name}: twitter card tag`);
  for (const s of expectInHtml) check(html.includes(s), `${name}: tags mention "${s}"`);
  for (const s of expectNotInHtml) check(!html.includes(s), `${name}: tags don't mention "${s}"`);
  if (!og) return;
  const img = await fetch(og.replace(/^https?:\/\/[^/]+/, BASE));
  const buf = Buffer.from(await img.arrayBuffer());
  check(img.status === 200, `${name}: image 200 (got ${img.status})`);
  check((img.headers.get("content-type") ?? "").startsWith("image/png"), `${name}: image is PNG`);
  const size = pngSize(buf);
  check(size?.w === 1200 && size?.h === 630, `${name}: 1200×630 (got ${size?.w}×${size?.h})`);
  if (OUT) writeFileSync(join(OUT, `${name}.png`), buf);
}

const user = await prisma.user.create({
  data: { email: `e2e-og-${hex().slice(0, 8)}@example.invalid`, name: "Samira Testerson" },
});
try {
  const trip = await prisma.trip.create({
    data: {
      createdBy: user.id,
      tripName: "Tuscany Long Weekend",
      startDate: new Date("2027-05-03"),
      endDate: new Date("2027-05-06"),
      startCity: "Rome",
      startCountry: "IT",
      endCity: "Florence",
      endCountry: "IT",
      countries: ["IT"],
    },
  });
  const shareToken = hex();
  const slot = JSON.stringify({ time: "09:00", activity: "Walk", location: "Centro", duration_hrs: 2, est_cost_usd: 0, booking_required: false, notes: "" });
  await prisma.itinerary.create({
    data: {
      tripId: trip.id,
      modelVersion: "e2e",
      rawPrompt: "",
      rawResponse: "",
      shareToken,
      isShared: true,
      days: {
        create: ["Rome", "Rome", "Siena", "Florence"].map((city, i) => ({
          dayNumber: i + 1,
          date: new Date(`2027-05-0${3 + i}`),
          countryCode: "IT",
          city,
          dayTheme: "e2e",
          morningActivity: slot,
          afternoonActivity: slot,
          eveningActivity: slot,
          timezone: "Europe/Rome",
        })),
      },
    },
  });
  const live = hex();
  const expired = hex();
  await prisma.tripInvite.createMany({
    data: [
      { tripId: trip.id, role: "editor", token: live, createdBy: user.id },
      { tripId: trip.id, role: "viewer", token: expired, createdBy: user.id, createdAt: new Date(Date.now() - 2 * 86_400_000) },
    ],
  });
  const group = await prisma.trip.create({
    data: {
      createdBy: user.id,
      tripName: "Summer Crew 2027",
      startDate: new Date("2027-07-01"),
      endDate: new Date("2027-07-07"),
      startCity: "",
      startCountry: "IT",
      endCity: "",
      endCountry: "IT",
      countries: [],
      groupStage: "dates",
    },
  });
  const groupToken = hex();
  await prisma.tripInvite.create({ data: { tripId: group.id, role: "editor", token: groupToken, createdBy: user.id } });

  await checkLink("invite-live", `/join/${live}`, ["Tuscany Long Weekend", "Samira invited you", "May 3 – 6, 2027"], ["Testerson", "example.invalid"]);
  await checkLink("invite-expired", `/join/${expired}`, ["Via — AI Travel Planner"], ["Tuscany", "Samira", "Testerson"]);
  await checkLink("invite-group-gathering", `/join/${groupToken}`, ["Summer Crew 2027", "Dates to be decided"], ["Testerson"]);
  await checkLink("invite-dead", `/join/${hex()}`, ["Via — AI Travel Planner"]);
  await checkLink("share", `/share/${shareToken}`, ["Tuscany Long Weekend", "Rome, Siena, Florence"], ["Samira", "Testerson"]);
} finally {
  await prisma.user.delete({ where: { id: user.id } }); // cascades to trips, itineraries, invites
  await prisma.$disconnect();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
