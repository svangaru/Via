/**
 * End-to-end check of background work for confirmed trips only (phase 5.7)
 * against a running dev server and the shared DB: the weather cron's day list,
 * the "Confirm the plan" notice, book-by reminders and saved backups. Reads
 * the cron's query; never runs the cron (it would refresh real trips).
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-background.mts
 */
import { prisma } from "@via/db/client";
import { addDays, todayIso } from "@via/core/dates";
import { cachedGroundingContext } from "@via/integrations/cache";
import { forecastDaysToRefresh } from "@via/db/weather-refresh";
import { createTestUser, deleteTestUser, type TestUser } from "./e2e-auth.mts";
import { call, check, finish, makeDays, makeTrip, page } from "./e2e-helpers.mts";

const today = todayIso();
const start = addDays(today, 3);
const { experiences } = await cachedGroundingContext(["IT"], start, addDays(start, 2));
const rome = experiences.filter((e) => e.city === "Rome" && e.category !== "nightlife");
const booked = rome.find((e) => e.requires_booking && (e.book_ahead_days ?? 1) >= 1);
const rest = rome.filter((e) => e !== booked).map((e) => e.name);
if (!booked || rest.length < 6) throw new Error("Rome data not suitable");
const days = makeDays(start, 3, [[booked.name, rest[0], rest[1]], [rest[2], rest[3], rest[4]], [rest[5]]]);

const users: TestUser[] = [];
try {
  const owner = await createTestUser("Olivia Owner");
  users.push(owner);
  const a = await makeTrip({ owner, start, days, name: "E2E confirmed" });
  const b = await makeTrip({ owner, start, days, name: "E2E unconfirmed" });

  const pageB = await page(owner, `/trip/${b.trip.id}`);
  check(pageB.html.includes("Confirm the plan to get forecast updates"), "unconfirmed trip in the forecast window shows the notice");
  check(!pageB.html.includes("Book soon"), "unconfirmed trip: no book-by reminders");
  const before = await prisma.itineraryDay.findMany({ where: { itineraryId: a.itineraryId }, select: { alternates: true } });
  check(before.every((d) => d.alternates === null), "no backups saved before confirming");

  check((await call(owner, "POST", `/api/trips/${a.trip.id}/plan`)).status === 200, "confirm trip A");
  const pageA = await page(owner, `/trip/${a.trip.id}`);
  check(!pageA.html.includes("Confirm the plan to get forecast updates"), "confirmed trip: no notice");
  check(pageA.html.includes("Book soon") && pageA.html.includes(booked.name), `confirmed trip shows the book-by reminder for ${booked.name}`);
  const after = await prisma.itineraryDay.findMany({ where: { itineraryId: a.itineraryId }, select: { alternates: true } });
  check(after.some((d) => d.alternates !== null), "confirming saved backups on the active plan");

  const refresh = await forecastDaysToRefresh(today);
  const trips = new Set(refresh.map((d) => d.itinerary.tripId));
  check(trips.has(a.trip.id), "weather cron refreshes the confirmed trip");
  check(!trips.has(b.trip.id), "weather cron skips the unconfirmed trip");
  check([...trips].length > 0 && refresh.every((d) => d.date >= new Date(today)), "cron days are from today on");

  // An edit while confirmed carries the backups to the new version.
  const alt = await call(owner, "POST", `/api/trips/${a.trip.id}/slot`, { action: "alternatives", dayNumber: 2, slot: "morning" });
  const to = (alt.json.alternatives as { name: string }[] | undefined)?.[0]?.name;
  if (to) {
    await call(owner, "POST", `/api/trips/${a.trip.id}/slot`, { action: "swap", dayNumber: 2, slot: "morning", to });
    const v = await prisma.itinerary.findFirst({ where: { tripId: a.trip.id, isActive: true }, include: { days: true } });
    check(!!v && v.id !== a.itineraryId && v.days.some((d) => d.alternates !== null), "the edited version keeps the backups");
  }

  // Undo: back out of the cron.
  await call(owner, "DELETE", `/api/trips/${a.trip.id}/plan`);
  const again = new Set((await forecastDaysToRefresh(today)).map((d) => d.itinerary.tripId));
  check(!again.has(a.trip.id), "after undo the cron skips it again");
} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
finish();
