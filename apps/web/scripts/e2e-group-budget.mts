/**
 * End-to-end check of the group budget level (phase 5, Dec 18, 2026) against
 * a running dev server and the shared DB: throwaway organizer, editor and
 * viewer on a group trip at the preferences step. Cleans up after itself.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-group-budget.mts
 */
import { prisma } from "@via/db/client";
import { addDays } from "@via/core/dates";
import { createTestUser, deleteTestUser, type TestUser } from "./e2e-auth.mts";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
type Budget = { mine: string | null; affordable: string | null; chosen: string | null; level: string | null; answered: number; people: number; perPersonUsd: number | null };

const users: TestUser[] = [];
try {
  const [org, ed, vi] = await Promise.all(["Olga Organizer", "Ed Member", "Val Member"].map((n) => createTestUser(n)));
  users.push(org, ed, vi);
  const start = addDays(new Date().toISOString().slice(0, 10), 40);
  const trip = await prisma.trip.create({
    data: {
      createdBy: org.id,
      tripName: "E2E budget trip",
      startDate: new Date(start),
      endDate: new Date(addDays(start, 6)),
      startCity: "Lisbon",
      startCountry: "PT",
      endCity: "Lisbon",
      endCountry: "PT",
      countries: ["PT"],
      isCollaborative: true,
      groupStage: "preferences",
      windowStart: new Date(start),
      windowEnd: new Date(addDays(start, 20)),
      minDays: 7,
      maxDays: 7,
      datesPickedAt: new Date(),
      collaborators: { create: [{ userId: ed.id, role: "editor" }, { userId: vi.id, role: "viewer" }] },
    },
  });
  const api = `${BASE}/api/trips/${trip.id}/group`;
  const act = async (u: TestUser, body: unknown) => {
    const r = await fetch(api, { method: "POST", headers: { cookie: u.cookie, "Content-Type": "application/json", origin: BASE }, body: JSON.stringify(body) });
    return { status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  const view = async (u: TestUser): Promise<Budget> => {
    const r = await fetch(api, { headers: { cookie: u.cookie } });
    const j = (await r.json()) as { budget?: Budget; view?: { budget: Budget } };
    return (j.budget ?? j.view?.budget)!;
  };
  const prefBudget = async () => Number((await prisma.tripPreference.findUnique({ where: { tripId: trip.id } }))?.budgetPerDayUsd ?? NaN);

  let b = await view(org);
  check(b.affordable === null && b.answered === 0 && b.people === 3, `nobody answered yet (${JSON.stringify(b)})`);

  check((await act(org, { action: "myBudget", level: "luxury" })).status === 200, "organizer picks luxury");
  check((await act(ed, { action: "myBudget", level: "comfortable" })).status === 200, "editor picks comfortable");
  check((await act(vi, { action: "myBudget", level: "moderate" })).status === 200, "viewer picks moderate (any member can)");
  b = await view(ed);
  check(b.affordable === "moderate" && b.answered === 3, `group can afford moderate (${b.affordable})`);
  check(b.mine === "comfortable", "each person sees their own pick");
  check(b.level === "moderate" && b.chosen === null, "trip level defaults to the affordable level");
  check(b.perPersonUsd === 150 * 7, `per-person estimate for 7 days (${b.perPersonUsd})`);
  check((await prefBudget()) === 150, "planner budget follows the default ($150/day)");
  check(
    Object.keys(b).sort().join(",") === "affordable,answered,chosen,days,level,mine,people,perPersonUsd",
    `budget view has no per-person levels (keys: ${Object.keys(b).join(", ")})`,
  );

  const denied = await act(ed, { action: "tripBudget", level: "luxury" });
  check(denied.status === 403, `only the organizer sets the trip level (got ${denied.status})`);
  check((await act(org, { action: "tripBudget", level: "comfortable" })).status === 200, "organizer picks comfortable");
  b = await view(vi);
  check(b.level === "comfortable" && b.chosen === "comfortable", "trip level is the organizer's pick");
  check((await prefBudget()) === 250, "planner budget follows the pick ($250/day)");

  check((await act(vi, { action: "myBudget", level: "budget" })).status === 200, "viewer lowers to budget");
  b = await view(org);
  check(b.affordable === "budget" && b.level === "comfortable", "affordable drops; the organizer's pick stays");
  check((await prefBudget()) === 250, "planner budget unchanged while the organizer's pick stands");

  check((await act(org, { action: "tripBudget", level: null })).status === 200, "organizer goes back to the default");
  b = await view(org);
  check(b.level === "budget" && b.chosen === null, "trip level back to what everyone can afford");
  check((await prefBudget()) === 80, "planner budget $80/day");

  const page = await fetch(`${BASE}/group/${trip.id}`, { headers: { cookie: ed.cookie } });
  const html = (await page.text()).replace(/<!-- -->/g, "");
  check(page.status === 200 && html.includes("Everyone can afford") && html.includes("Trip budget: Budget"), "group page shows the budget card");
  check(!html.includes("Trip budget level (you decide"), "non-organizer has no level picker");
} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
