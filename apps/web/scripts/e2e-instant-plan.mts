/**
 * End-to-end check of instant plans (phase 5.7) against a running dev server
 * and the shared DB, with a stub in place of Claude (no API cost): the
 * planner's version is saved and shown before the writer finishes, editing
 * waits, the written text replaces it in place (same version), and the
 * planner's version stays when writing fails or doesn't line up.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-instant-plan.mts
 */
import { prisma } from "@via/db/client";
import { addDays, todayIso } from "@via/core/dates";
import { dbToPrefs, dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { NO_USAGE } from "@via/integrations/pricing";
import { planTrip, planToItinerary } from "@via/ml/planner";
import type { Itinerary } from "@via/core/itinerary/schema";
import { DraftKeptError, writeTrip } from "../src/server/itinerary/instant.ts";
import type { GenerateResult } from "../src/server/itinerary/generate.ts";
import { createTestUser, deleteTestUser, type TestUser } from "./e2e-auth.mts";
import { BASE, call, check, finish, makeDays, makeTrip, page } from "./e2e-helpers.mts";

const start = addDays(todayIso(), 40);
const { experiences, events } = await cachedGroundingContext(["IT"], start, addDays(start, 3));

const fake = (itinerary: Itinerary, source: GenerateResult["source"] = "claude"): GenerateResult => ({
  itinerary,
  engine: "live",
  source,
  status: "ok",
  model: "stub-writer",
  usage: NO_USAGE,
  costUsdMicros: 0,
  latencyMs: 0,
  rawPrompt: "stub prompt",
  rawResponse: "stub response",
});

async function freshTrip(owner: TestUser, editor: TestUser) {
  const { trip } = await makeTrip({ owner, members: [[editor, "editor"]], start, days: makeDays(start, 4, []) });
  await prisma.itinerary.deleteMany({ where: { tripId: trip.id } });
  const full = await prisma.trip.findUniqueOrThrow({ where: { id: trip.id }, include: { preferences: true } });
  const prefs = dbToPrefs(full.preferences);
  const draft = planToItinerary(planTrip({ trip: dbToTripInput(full, full.preferences), prefs, experiences, events }), prefs);
  return { tripId: trip.id, draft };
}

const versions = (tripId: string) => prisma.itinerary.count({ where: { tripId } });
const users: TestUser[] = [];
try {
  const [owner, editor] = await Promise.all(["Olivia Owner", "Eddie Editor"].map((n) => createTestUser(n)));
  users.push(owner, editor);

  // --- Claude writes it: the draft shows first, then the text replaces it in place ---
  {
    const { tripId, draft } = await freshTrip(owner, editor);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let draftedId: string | null = null;
    const saved: string[] = [];
    const run = writeTrip({
      tripId,
      experiences,
      events,
      instant: true,
      afterSave: async (id) => void saved.push(id),
      onDrafted: (id) => (draftedId = id),
      generate: async (onDraft) => {
        await onDraft!(draft);
        await gate;
        return fake(draft.map((d) => ({ ...d, day_theme: `Written: day ${d.day_number}`, morning: { ...d.morning, tips: "Stub writer tip" } })));
      },
    });
    while (!draftedId) await new Promise((r) => setTimeout(r, 100));
    const row = await prisma.itinerary.findFirst({ where: { tripId, isActive: true } });
    check(row?.id === draftedId && !!row.writingSince && row.generationSource === "planner", "the planner's version is saved at once, marked as writing");
    check(saved.length === 1 && saved[0] === draftedId, "the pick is linked to the draft right away");
    const p = await page(owner, `/trip/${tripId}`);
    check(p.status === 200 && p.html.includes("Writing the details") && p.html.includes(draft[0].morning.activity), "the trip page shows the draft with Writing the details");
    const slot = await call(editor, "POST", `/api/trips/${tripId}/slot`, { action: "alternatives", dayNumber: 1, slot: "morning" });
    check(slot.status === 409, `slot changes wait while writing (got ${slot.status})`);
    const conf = await call(owner, "POST", `/api/trips/${tripId}/plan`);
    check(conf.status === 409, `confirming waits while writing (got ${conf.status})`);
    const regen = await call(owner, "POST", `/api/trips/${tripId}/regenerate-day`, { dayNumber: 1 });
    check(regen.status === 409, `day redo waits while writing (got ${regen.status})`);

    release();
    const out = await run;
    const after = await prisma.itinerary.findFirst({ where: { tripId, isActive: true }, include: { days: { orderBy: { dayNumber: "asc" } } } });
    check(out.drafted && out.itineraryId === draftedId && after?.id === draftedId, "the written text lands in the same version");
    check((await versions(tripId)) === 1, "still one version");
    check(after?.writingSince === null && after.generationSource === "claude" && after.modelVersion === "stub-writer", "writing marker cleared, source is the writer");
    check(after?.days[0].dayTheme === "Written: day 1" && JSON.parse(after.days[0].morningActivity).tips === "Stub writer tip", "days carry the written text");
    check(after?.days.every((d, i) => d.city === draft[i].city && JSON.parse(d.morningActivity).activity === draft[i].morning.activity) ?? false, "same days and places as the draft");
    const p2 = await page(owner, `/trip/${tripId}`);
    check(!p2.html.includes("Writing the details") && p2.html.includes("Written: day 1"), "the page shows the written version, no banner");
    const slot2 = await call(editor, "POST", `/api/trips/${tripId}/slot`, { action: "alternatives", dayNumber: 1, slot: "morning" });
    check(slot2.status === 200, `editing opens once written (got ${slot2.status})`);
  }

  // --- Claude fails: the planner's version stays, no error for the traveler ---
  {
    const { tripId, draft } = await freshTrip(owner, editor);
    let threw: unknown = null;
    try {
      await writeTrip({
        tripId,
        experiences,
        events,
        instant: true,
        afterSave: async () => undefined,
        generate: async (onDraft) => {
          await onDraft!(draft);
          throw new Error("stub: Claude timed out");
        },
      });
    } catch (err) {
      threw = err;
    }
    check(threw instanceof DraftKeptError, "a failure after the draft is reported as draft kept");
    const kept = await prisma.itinerary.findFirst({ where: { tripId, isActive: true }, include: { days: { orderBy: { dayNumber: "asc" } } } });
    check(!!kept && kept.writingSince === null && kept.generationSource === "planner", "the planner's version stays, writing marker cleared");
    check(kept?.days.length === draft.length && JSON.parse(kept.days[0].morningActivity).activity === draft[0].morning.activity, "with the planner's days");
    const p = await page(owner, `/trip/${tripId}`);
    check(p.status === 200 && !p.html.includes("Writing the details"), "trip page opens normally, no error");
  }

  // --- Written days don't line up: the planner's version stays ---
  {
    const { tripId, draft } = await freshTrip(owner, editor);
    const out = await writeTrip({
      tripId,
      experiences,
      events,
      instant: true,
      afterSave: async () => undefined,
      generate: async (onDraft) => {
        await onDraft!(draft);
        return fake(draft.map((d, i) => (i === 0 ? { ...d, city: "Somewhere Else", day_theme: "wrong" } : d)));
      },
    });
    const row = await prisma.itinerary.findUnique({ where: { id: out.itineraryId }, include: { days: { orderBy: { dayNumber: "asc" } } } });
    check(row?.generationSource === "planner" && row.days[0].city === draft[0].city && row.writingSince === null, "misaligned text is not used; planner version kept");
  }

  // --- A writer that died: the marker goes stale and editing opens again ---
  {
    const { tripId, draft } = await freshTrip(owner, editor);
    await writeTrip({ tripId, experiences, events, instant: true, afterSave: async () => undefined, generate: async (onDraft) => (await onDraft!(draft), fake(draft)) });
    await prisma.itinerary.updateMany({ where: { tripId }, data: { writingSince: new Date(Date.now() - 7 * 60_000) } });
    const slot = await call(editor, "POST", `/api/trips/${tripId}/slot`, { action: "alternatives", dayNumber: 1, slot: "morning" });
    check(slot.status === 200, `a stale writing marker doesn't lock the trip (got ${slot.status})`);
  }

  // --- No pick (instant: false): saved once, at the end, as before ---
  {
    const { tripId, draft } = await freshTrip(owner, editor);
    const out = await writeTrip({ tripId, experiences, events, instant: false, afterSave: async () => undefined, generate: async (onDraft) => (check(onDraft === undefined, "no draft hook without a pick"), fake(draft, "mock")) });
    check(!out.drafted && (await versions(tripId)) === 1, "saved once without a draft");
  }

  // --- The real route with the mock engine (local dev): a pick saves once, no draft ---
  {
    const { tripId } = await freshTrip(owner, editor);
    const opts = await call(owner, "POST", `/api/trips/${tripId}/options`, { dismiss: [] });
    const optionId = (opts.json.options as { id: string }[] | undefined)?.[0]?.id;
    check(opts.status === 200 && !!optionId, `options for a pick (got ${opts.status})`);
    if (optionId) {
      const r = await fetch(`${BASE}/api/generate`, {
        method: "POST",
        headers: { cookie: owner.cookie, "Content-Type": "application/json", origin: BASE },
        body: JSON.stringify({ tripId, engine: "live", optionId }),
      });
      const body = await r.text();
      check(r.status === 200 && body.includes('"type":"done"') && !body.includes('"writing":true'), "mock pick: one done, no draft");
      const rows = await prisma.itinerary.findMany({ where: { tripId } });
      check(rows.length === 1 && rows[0].writingSince === null, "mock pick: one version, not writing");
      const opt = await prisma.itineraryOption.findUnique({ where: { id: optionId } });
      check(opt?.chosen === true && opt.itineraryId === rows[0]?.id, "the pick is linked to its itinerary");
    }
  }
} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
finish();
