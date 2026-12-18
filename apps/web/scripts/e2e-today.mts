/**
 * End-to-end check of the Today view (phase 5.7) against a running dev server
 * and the shared DB: phones open it on a confirmed trip's days (in the trip's
 * zone), the buttons show changes before saving, viewers can't change
 * anything. Throwaway users; everything is deleted at the end.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-today.mts
 */
import { prisma } from "@via/db/client";
import { addDays, todayInZone } from "@via/core/dates";
import { cachedGroundingContext } from "@via/integrations/cache";
import { createTestUser, deleteTestUser, type TestUser } from "./e2e-auth.mts";
import { call, check, finish, makeDays, makeTrip, page } from "./e2e-helpers.mts";

const PHONE = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" };
const DESKTOP = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15" };

const today = todayInZone("Europe/Rome");
const start = addDays(today, -1); // today is day 2
const { experiences } = await cachedGroundingContext(["IT"], start, addDays(start, 2));
const rome = experiences.filter((e) => e.city === "Rome");
// Outdoor or mixed places fill the trip, so the indoor ones are free for "Raining".
const outdoorish = rome.filter((e) => (e.setting === "outdoor" || e.setting === "mixed") && e.category !== "nightlife").map((e) => e.name);
const indoorSet = new Set(rome.filter((e) => e.setting === "indoor").map((e) => e.name));
if (outdoorish.length < 9 || indoorSet.size < 1) throw new Error(`Rome data not suitable (${outdoorish.length} outdoor/mixed, ${indoorSet.size} indoor)`);
const outdoor = outdoorish.slice(0, 3);
const others = outdoorish.slice(3);
const days = makeDays(start, 3, [
  [others[0], others[1], others[2]],
  [outdoor[0], outdoor[1], outdoor[2]],
  [others[3], others[4], others[5]],
]);

const users: TestUser[] = [];
try {
  const [owner, viewer] = await Promise.all(["Olivia Owner", "Vera Viewer"].map((n) => createTestUser(n)));
  users.push(owner, viewer);
  const { trip } = await makeTrip({ owner, members: [[viewer, "viewer"]], start, days });
  const tripPath = `/trip/${trip.id}`;

  const unconfirmed = await page(owner, tripPath, PHONE);
  check(unconfirmed.status === 200, `phone, unconfirmed trip: no Today redirect (got ${unconfirmed.status})`);

  check((await call(owner, "POST", `/api/trips/${trip.id}/plan`)).status === 200, "owner confirms");
  const phone = await page(owner, tripPath, PHONE);
  check(phone.status === 307 && phone.location?.endsWith(`/trip/${trip.id}/today`) === true, `phone opens the Today view (got ${phone.status} ${phone.location})`);
  const full = await page(owner, `${tripPath}?view=full`, PHONE);
  check(full.status === 200, "phone: ?view=full shows the full itinerary");
  const desk = await page(owner, tripPath, DESKTOP);
  check(desk.status === 200 && desk.html.includes(`/trip/${trip.id}/today`), "desktop: full itinerary with a Today link");

  const t = await page(owner, `${tripPath}/today`, PHONE);
  check(t.status === 200 && t.html.includes("Day 2"), `Today view shows day 2 in Rome's zone (got ${t.status})`);
  check(t.html.includes(outdoor[0]) && t.html.includes("Full itinerary"), "Today view lists today's slots and links the full itinerary");
  check(t.html.includes("Running late") && t.html.includes("Raining") && t.html.includes("Need food nearby") && t.html.includes("I missed this"), "owner sees the four big buttons");
  const vt = await page(viewer, `${tripPath}/today`, PHONE);
  check(vt.status === 200 && !vt.html.includes(">Running late<") && vt.html.includes("Need food nearby"), "viewer sees the day and food, not the change buttons");

  const versions = () => prisma.itinerary.count({ where: { tripId: trip.id } });
  const before = await versions();

  // Raining: indoor places only, and nothing is saved until one is picked.
  const rain = await call(owner, "POST", `/api/trips/${trip.id}/slot`, { action: "alternatives", dayNumber: 2, slot: "morning", indoorOnly: true });
  const dry = (rain.json.alternatives as { name: string }[] | undefined) ?? [];
  check(rain.status === 200 && dry.every((a) => indoorSet.has(a.name)), `Raining offers only indoor places (${dry.map((a) => a.name).join(", ") || "none"})`);
  if (dry[0]) {
    const sw = await call(owner, "POST", `/api/trips/${trip.id}/slot`, { action: "swap", dayNumber: 2, slot: "morning", to: dry[0].name, reason: "weather" });
    check(sw.status === 200, "accepting a rain swap saves");
    const logged = await prisma.planChange.findFirst({ where: { tripId: trip.id, reason: "weather" } });
    check(!!logged, "the swap is logged with reason weather");
  }
  const afterRain = await versions();
  check(afterRain === before + (dry[0] ? 1 : 0), "only the accepted swap made a version");

  // Running late: the preview saves nothing.
  const late = await call(owner, "POST", `/api/trips/${trip.id}/slot`, { action: "replan", dayNumber: 2, at: new Date().toISOString() });
  check(late.status === 200 || late.status === 409, `running late preview (got ${late.status})`);
  check((await versions()) === afterRain, "running-late preview saved nothing");

  // Something else: Haiku (or its fallback) is shown first, saved only on Accept.
  const redo = await call(owner, "POST", `/api/trips/${trip.id}/slot`, { action: "redo", dayNumber: 2, slot: "evening", note: "somewhere quiet", preview: true });
  const proposal = redo.json.proposal as { proposalId: string; after: { activity: string } } | undefined;
  check(redo.status === 200 && !!proposal?.proposalId, `Something else returns a proposal (got ${redo.status})`);
  check((await versions()) === afterRain, "the proposal saved nothing");
  if (proposal) {
    const vAccept = await call(viewer, "POST", `/api/trips/${trip.id}/slot`, { action: "redo_accept", dayNumber: 2, proposalId: proposal.proposalId });
    check(vAccept.status === 403, `viewer can't accept (got ${vAccept.status})`);
    const acc = await call(owner, "POST", `/api/trips/${trip.id}/slot`, { action: "redo_accept", dayNumber: 2, proposalId: proposal.proposalId });
    check(acc.status === 200, `owner accepts the proposal (got ${acc.status})`);
    check((await versions()) === afterRain + 1, "accepting made one new version");
    const again = await call(owner, "POST", `/api/trips/${trip.id}/slot`, { action: "redo_accept", dayNumber: 2, proposalId: proposal.proposalId });
    check(again.status === 410, `a proposal is accepted once (got ${again.status})`);
  }
  check((await prisma.trip.findUnique({ where: { id: trip.id } }))?.status === "confirmed", "still confirmed after in-trip changes");

  // A confirmed trip that starts tomorrow (in its zone) doesn't open Today yet.
  const later = await makeTrip({ owner, start: addDays(today, 1), days: makeDays(addDays(today, 1), 2, [[others[0]]]) });
  await call(owner, "POST", `/api/trips/${later.trip.id}/plan`);
  const notYet = await page(owner, `/trip/${later.trip.id}`, PHONE);
  check(notYet.status === 200, `phone: trip starting tomorrow shows the itinerary (got ${notYet.status})`);
  const notYetToday = await page(owner, `/trip/${later.trip.id}/today`, PHONE);
  check(notYetToday.status === 307 && notYetToday.location?.includes("view=full") === true, "the Today URL sends it back to the full itinerary");
} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
finish();
