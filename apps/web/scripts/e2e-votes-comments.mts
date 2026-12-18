/**
 * End-to-end check (Dec 18, 2026) against a running dev server and the shared DB:
 * - people vote for several countries; the most-voted one leads and wins on advance;
 * - only a comment's author deletes it (not the owner), through the app and through RLS.
 * Throwaway organizer and member; cleans up after itself.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-votes-comments.mts
 */
import { createClient } from "@supabase/supabase-js";
import { prisma } from "@via/db/client";
import { addDays } from "@via/core/dates";
import { createTestUser, deleteTestUser, realtimeTransport, type TestUser } from "./e2e-auth.mts";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
type Dest = { myVotes: string[]; votes: { counts: { choice: string; votes: number }[]; leader: string | null; tie: boolean } };

const users: TestUser[] = [];
try {
  const [org, mem] = await Promise.all(["Olga Organizer", "Max Member"].map((n) => createTestUser(n)));
  users.push(org, mem);
  const start = addDays(new Date().toISOString().slice(0, 10), 40);
  const trip = await prisma.trip.create({
    data: {
      createdBy: org.id,
      tripName: "E2E votes trip",
      startDate: new Date(start),
      endDate: new Date(addDays(start, 6)),
      startCity: "",
      startCountry: "",
      endCity: "",
      endCountry: "",
      countries: [],
      shortlist: ["PT", "GR", "JP"],
      isCollaborative: true,
      groupStage: "destination",
      windowStart: new Date(start),
      windowEnd: new Date(addDays(start, 20)),
      minDays: 7,
      maxDays: 7,
      datesPickedAt: new Date(),
      collaborators: { create: [{ userId: mem.id, role: "editor" }] },
    },
  });
  const api = `${BASE}/api/trips/${trip.id}/group`;
  const act = async (u: TestUser, body: unknown) => {
    const r = await fetch(api, { method: "POST", headers: { cookie: u.cookie, "Content-Type": "application/json", origin: BASE }, body: JSON.stringify(body) });
    return { status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  const dest = async (u: TestUser): Promise<Dest> => {
    const j = (await (await fetch(api, { headers: { cookie: u.cookie } })).json()) as { destination: Dest };
    return j.destination;
  };
  const vote = (u: TestUser, choice: string, on = true) => act(u, { action: "vote", topic: "destination", choice, on });

  // ── Multiple votes ──
  check((await vote(mem, "PT")).status === 200, "member votes Portugal");
  check((await vote(mem, "GR")).status === 200, "member also votes Greece");
  check((await vote(mem, "GR")).status === 200, "a repeated vote is harmless");
  let d = await dest(mem);
  check(d.myVotes.sort().join() === "GR,PT", `member has two votes (${d.myVotes.join()})`);
  check(d.votes.tie && d.votes.leader === null, "Portugal and Greece tie at one each");
  check((await vote(org, "GR")).status === 200, "organizer votes Greece");
  d = await dest(org);
  check(d.votes.leader === "GR" && d.votes.counts[0]?.votes === 2, `Greece leads with 2 (${JSON.stringify(d.votes.counts)})`);
  check(d.myVotes.join() === "GR", "organizer sees only their own votes");
  check((await vote(mem, "GR", false)).status === 200, "member takes back Greece");
  d = await dest(mem);
  check(d.myVotes.join() === "PT" && d.votes.tie, "back to a tie, member keeps Portugal");
  const bad = await vote(mem, "BR");
  check(bad.status === 400, `can't vote for a country off the shortlist (got ${bad.status})`);
  check((await vote(mem, "GR")).status === 200, "member votes Greece again");
  const logged = await prisma.tripActivity.count({ where: { tripId: trip.id, kind: "voted" } });
  check(logged === 4, `each new vote is logged once, repeats and take-backs aren't (${logged})`);
  const adv = await act(org, { action: "advance" });
  const after = await prisma.trip.findUniqueOrThrow({ where: { id: trip.id }, select: { countries: true, groupStage: true } });
  check(adv.status === 200 && after.countries.join() === "GR" && after.groupStage === "preferences", `the most-voted country goes (${after.countries.join()})`);

  // ── Only the author deletes a comment ──
  const theirs = await prisma.dayComment.create({ data: { tripId: trip.id, userId: mem.id, dayNumber: 1, body: "Member's note" } });
  const ownersOwn = await prisma.dayComment.create({ data: { tripId: trip.id, userId: org.id, dayNumber: 1, body: "Owner's note" } });
  const del = (u: TestUser, id: string) => fetch(`${BASE}/api/trips/${trip.id}/comments/${id}`, { method: "DELETE", headers: { cookie: u.cookie, origin: BASE } });
  const ownerTry = await del(org, theirs.id);
  check(ownerTry.status === 404, `owner can't delete someone else's comment (got ${ownerTry.status})`);
  check(!!(await prisma.dayComment.findUnique({ where: { id: theirs.id } })), "the comment is still there");

  // Straight through Supabase, as the owner: RLS must refuse too.
  const asOwner = createClient(url, key, { global: { headers: { Authorization: `Bearer ${org.session.access_token}` } }, auth: { persistSession: false }, realtime: realtimeTransport });
  await asOwner.from("day_comments").delete().eq("id", theirs.id);
  check(!!(await prisma.dayComment.findUnique({ where: { id: theirs.id } })), "RLS stops the owner deleting it directly");
  await asOwner.from("day_comments").delete().eq("id", ownersOwn.id);
  check(!(await prisma.dayComment.findUnique({ where: { id: ownersOwn.id } })), "RLS lets the owner delete their own");

  check((await del(mem, theirs.id)).status === 200, "the author deletes their own comment");
  check(!(await prisma.dayComment.findUnique({ where: { id: theirs.id } })), "and it's gone");
} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
