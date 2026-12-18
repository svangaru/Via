/**
 * End-to-end check of live updates (phase 5, Dec 18, 2026) against Supabase
 * Realtime and the shared DB. A member on the trip's private channel gets a
 * message for each change; a signed-in non-member, a signed-out visitor and a
 * public channel on the same topic get nothing. Messages carry no row data.
 * Throwaway users and trip, deleted at the end. No dev server needed.
 *
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-realtime.mts
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { prisma } from "@via/db/client";
import { createTestUser, deleteTestUser, realtimeTransport, type TestUser } from "./e2e-auth.mts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Listener {
  name: string;
  client: SupabaseClient;
  channel: RealtimeChannel;
  status: string;
  got: Record<string, unknown>[];
}

async function listen(name: string, tripId: string, user: TestUser | null, isPrivate = true, viaSession = false): Promise<Listener> {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: realtimeTransport });
  if (user && viaSession) {
    // What the browser hook does: a signed-in client, then setAuth() with no token.
    await client.auth.setSession({ access_token: user.session.access_token, refresh_token: user.session.refresh_token });
    await client.realtime.setAuth();
  } else if (user) await client.realtime.setAuth(user.session.access_token);
  const l: Listener = { name, client, channel: null as unknown as RealtimeChannel, status: "PENDING", got: [] };
  l.channel = client
    .channel(`trip:${tripId}`, { config: { private: isPrivate } })
    .on("broadcast", { event: "change" }, (m) => l.got.push(m.payload as Record<string, unknown>));
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 8000);
    l.channel.subscribe((status, err) => {
      l.status = err ? `${status}: ${err.message}` : status;
      if (status !== "PENDING") {
        clearTimeout(t);
        resolve();
      }
    });
  });
  return l;
}

const users: TestUser[] = [];
const listeners: Listener[] = [];
try {
  const [owner, member, outsider] = await Promise.all(["Rita Owner", "Mo Member", "Nina Nonmember"].map((n) => createTestUser(n)));
  users.push(owner, member, outsider);
  const trip = await prisma.trip.create({
    data: {
      createdBy: owner.id,
      tripName: "E2E realtime trip",
      startDate: new Date("2027-09-01"),
      endDate: new Date("2027-09-05"),
      startCity: "Athens",
      startCountry: "GR",
      endCity: "Athens",
      endCountry: "GR",
      countries: ["GR"],
      isCollaborative: true,
      collaborators: { create: [{ userId: member.id, role: "viewer" }] },
    },
  });
  // The outsider's own trip, so they are a member of something.
  await prisma.trip.create({
    data: { createdBy: outsider.id, tripName: "Elsewhere", startDate: new Date("2027-09-01"), endDate: new Date("2027-09-02"), startCity: "Rome", startCountry: "IT", endCity: "Rome", endCountry: "IT", countries: ["IT"] },
  });

  const m = await listen("member", trip.id, member, true, true);
  const o = await listen("owner", trip.id, owner);
  const x = await listen("non-member", trip.id, outsider);
  const anon = await listen("signed-out", trip.id, null);
  const pub = await listen("non-member on a public channel", trip.id, outsider, false);
  listeners.push(m, o, x, anon, pub);
  check(m.status === "SUBSCRIBED", `member joins the trip channel the way the browser hook does (${m.status})`);
  check(o.status === "SUBSCRIBED", `owner joins the trip channel (${o.status})`);
  check(x.status !== "SUBSCRIBED", `non-member can't join the private channel (${x.status})`);
  check(anon.status !== "SUBSCRIBED", `signed-out visitor can't join (${anon.status})`);
  await sleep(1000);

  // Changes made the way the app makes them (server-side Prisma).
  const comment = await prisma.dayComment.create({ data: { tripId: trip.id, dayNumber: 1, userId: owner.id, body: "Secret plan: ferry at 7" } });
  await prisma.activityVote.create({ data: { tripId: trip.id, userId: member.id, placeName: "Acropolis", value: 1 } });
  await prisma.tripAvailability.create({ data: { tripId: trip.id, userId: owner.id, startDate: new Date("2027-09-01"), endDate: new Date("2027-09-03") } });
  await prisma.dayComment.delete({ where: { id: comment.id } });
  await prisma.trip.update({ where: { id: trip.id }, data: { tripName: "E2E realtime trip (renamed)" } });
  await sleep(4000);

  const tables = m.got.map((p) => `${p.table}:${p.op}`);
  check(m.got.length >= 5, `member got every change (${tables.join(", ")})`);
  check(["day_comments:INSERT", "activity_votes:INSERT", "trip_availability:INSERT", "day_comments:DELETE", "trips:UPDATE"].every((t) => tables.includes(t)), "including the delete and the trip update");
  check(o.got.length >= 5, `owner got them too (${o.got.length})`);
  check(m.got.every((p) => Object.keys(p).every((k) => ["table", "op", "id"].includes(k))), "messages carry no row data");
  check(!JSON.stringify(m.got).includes("Secret plan"), "no comment text in any message");
  check(x.got.length === 0, `non-member received nothing (${x.got.length})`);
  check(anon.got.length === 0, `signed-out visitor received nothing (${anon.got.length})`);
  check(pub.got.length === 0, `public channel on the same topic received nothing (${pub.got.length})`);

  // Removed from the trip: no new channel.
  await prisma.tripCollaborator.deleteMany({ where: { tripId: trip.id, userId: member.id } });
  const gone = await listen("removed member", trip.id, member);
  listeners.push(gone);
  check(gone.status !== "SUBSCRIBED", `a removed member can't rejoin (${gone.status})`);
} finally {
  for (const l of listeners) await l.client.removeAllChannels();
  for (const u of users) await deleteTestUser(u.id);
  await prisma.$disconnect();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
