/**
 * End-to-end check of "Use this plan" (phase 5.7) against a running dev
 * server and the shared DB. Throwaway owner, editor, viewer and outsider;
 * everything is deleted at the end.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-plan-status.mts
 */
import { prisma } from "@via/db/client";
import { addDays } from "@via/core/dates";
import { cachedGroundingContext } from "@via/integrations/cache";
import { createTestUser, deleteTestUser, type TestUser } from "./e2e-auth.mts";
import { call, check, finish, makeDays, makeTrip, page } from "./e2e-helpers.mts";

const today = new Date().toISOString().slice(0, 10);
const start = addDays(today, 20);
const { experiences } = await cachedGroundingContext(["IT"], start, addDays(start, 2));
const rome = experiences.filter((e) => e.city === "Rome").map((e) => e.name);
const days = makeDays(start, 3, [[rome[0], rome[1], rome[2]], [rome[3], rome[4], rome[5]], [rome[6], rome[7], rome[8]]]);

const users: TestUser[] = [];
try {
  const [owner, editor, viewer, outsider] = await Promise.all(
    ["Olivia Owner", "Eddie Editor", "Vera Viewer", "Otto Outsider"].map((n) => createTestUser(n)),
  );
  users.push(owner, editor, viewer, outsider);
  const members: [TestUser, "editor" | "viewer"][] = [[editor, "editor"], [viewer, "viewer"]];

  // --- ordinary trip ---
  const { trip, itineraryId: v1 } = await makeTrip({ owner, members, start, days });
  const plan = `/api/trips/${trip.id}/plan`;

  const vPage = await page(viewer, `/trip/${trip.id}`);
  check(vPage.status === 200 && !vPage.html.includes(">Use this plan<"), "viewer sees no Use this plan button");
  const vTry = await call(viewer, "POST", plan);
  check(vTry.status === 403, `server refuses a viewer's confirm (got ${vTry.status})`);
  const oTry = await call(outsider, "POST", plan);
  check(oTry.status === 404, `outsider gets 404 (got ${oTry.status})`);
  check((await prisma.trip.findUnique({ where: { id: trip.id } }))?.status === "planning", "still planning after refused confirms");

  const ePage = await page(editor, `/trip/${trip.id}`);
  check(ePage.html.includes(">Use this plan<"), "editor sees Use this plan");
  const eOk = await call(editor, "POST", plan);
  check(eOk.status === 200 && eOk.json.itineraryId === v1, `editor confirms (got ${eOk.status} ${JSON.stringify(eOk.json)})`);
  const after = await prisma.trip.findUnique({ where: { id: trip.id } });
  check(after?.status === "confirmed" && after.confirmedBy === editor.id && !!after.confirmedAt, "trip is confirmed, by the editor");
  const vSees = await page(viewer, `/trip/${trip.id}`);
  check(vSees.html.includes("This is the plan") && vSees.html.includes("Confirmed by Eddie"), "viewer sees This is the plan, confirmed by Eddie");
  check(!vSees.html.includes(">Undo<"), "viewer has no Undo");

  const eUndo = await call(editor, "DELETE", plan);
  check(eUndo.status === 403, `editor can't undo (got ${eUndo.status})`);

  // An edit while confirmed: a new version that is the active plan; still confirmed.
  const alt = await call(editor, "POST", `/api/trips/${trip.id}/slot`, { action: "alternatives", dayNumber: 1, slot: "morning", exclude: [] });
  const to = (alt.json.alternatives as { name: string }[] | undefined)?.[0]?.name;
  check(!!to, `alternatives for day 1 morning (got ${alt.status})`);
  if (to) {
    const sw = await call(editor, "POST", `/api/trips/${trip.id}/slot`, { action: "swap", dayNumber: 1, slot: "morning", to });
    check(sw.status === 200, `editor swaps a slot while confirmed (got ${sw.status})`);
    const active = await prisma.itinerary.findFirst({ where: { tripId: trip.id, isActive: true } });
    check(!!active && active.id !== v1, "the edit is a new active version");
    check((await prisma.trip.findUnique({ where: { id: trip.id } }))?.status === "confirmed", "trip stays confirmed after the edit");
  }

  // Switch back to v1 while confirmed: v1 becomes the active plan, logged as a switch.
  const sw = await call(editor, "POST", `/api/trips/${trip.id}/versions/${v1}`);
  check(sw.status === 200 && sw.json.confirmed === true, `switch while confirmed (got ${sw.status})`);
  check((await prisma.itinerary.findFirst({ where: { tripId: trip.id, isActive: true } }))?.id === v1, "the switched-to version is the active plan");

  const oUndo = await call(owner, "DELETE", plan);
  check(oUndo.status === 200, `owner undoes (got ${oUndo.status})`);
  const undone = await prisma.trip.findUnique({ where: { id: trip.id } });
  check(undone?.status === "planning" && undone.confirmedAt === null && undone.confirmedBy === null, "undo restores planning");

  const log = (await prisma.planConfirmation.findMany({ where: { tripId: trip.id }, orderBy: { createdAt: "asc" } })).map((r) => r.action);
  check(log.join(",") === "confirm,switch,undo", `plan_confirmations log (${log.join(", ")})`);

  // A whole new plan un-confirms (persistItinerary resets status).
  await call(owner, "POST", plan);
  const { persistItinerary } = await import("@via/db/persist");
  await persistItinerary({ tripId: trip.id, itinerary: days, modelVersion: "e2e", generationSource: "mock", rawPrompt: "", rawResponse: "", experiences, events: [] });
  const regen = await prisma.trip.findUnique({ where: { id: trip.id } });
  check(regen?.status === "planning" && regen.confirmedBy === null, "regenerating the whole trip goes back to planning");

  // --- group trip: only the organizer confirms ---
  const g = await makeTrip({ owner, members, start, days, group: true, name: "E2E group" });
  const gEditor = await call(editor, "POST", `/api/trips/${g.trip.id}/plan`);
  check(gEditor.status === 403, `group trip: editor can't confirm (got ${gEditor.status})`);
  const gOwner = await call(owner, "POST", `/api/trips/${g.trip.id}/plan`);
  check(gOwner.status === 200, `group trip: organizer confirms (got ${gOwner.status})`);
  const gFeed = await page(viewer, `/group/${g.trip.id}`);
  check(gFeed.html.includes("confirmed the plan"), "group feed shows the confirm");

  // Profile: confirmed label, listed first among upcoming.
  await makeTrip({ owner, start: addDays(start, -10), days: makeDays(addDays(start, -10), 2, []), name: "E2E sooner" });
  const prof = await page(owner, "/profile");
  check(prof.html.includes("Confirmed · this is the plan"), "profile labels the confirmed trip");
} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
finish();
