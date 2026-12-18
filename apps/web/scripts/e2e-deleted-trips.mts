/**
 * End-to-end check of deleted trips and removed members (phase 5.7) against a
 * running dev server, Supabase Realtime and the shared DB:
 * - former members are told a trip was deleted (by whom, when);
 * - outsiders get the same "not on this trip" page for a live trip, a
 *   deleted trip, a trip that never existed and a malformed id;
 * - removed and left are told apart, and rejoining clears it;
 * - a deleted trip's invite link says so, with details only for former members;
 * - a member watching the trip gets the live message when it's deleted.
 * Throwaway users; everything is deleted at the end.
 *
 *   pnpm dev   (in another terminal)
 *   cd apps/web && pnpm exec dotenv -e ../../.env.local -e ../../.env -- npx tsx ./scripts/e2e-deleted-trips.mts
 */
import { randomUUID, createHash } from "node:crypto";
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { prisma } from "@via/db/client";
import { addDays, todayIso } from "@via/core/dates";
import { createTestUser, deleteTestUser, realtimeTransport, type TestUser } from "./e2e-auth.mts";
import { call, check, finish, makeDays, makeTrip, page } from "./e2e-helpers.mts";

const start = addDays(todayIso(), 30);
const days = makeDays(start, 2, []);
const main = (html: string, id: string) =>
  (html.match(/<main[\s\S]*?<\/main>/)?.[0] ?? "").replaceAll(id, "ID").replace(/href="\/(trip|group)\/ID"/g, 'href="/X/ID"');

async function listen(tripId: string, user: TestUser) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: realtimeTransport,
  });
  await client.realtime.setAuth(user.session.access_token);
  const got: Record<string, unknown>[] = [];
  let status = "PENDING";
  const channel: RealtimeChannel = client
    .channel(`trip:${tripId}`, { config: { private: true } })
    .on("broadcast", { event: "change" }, (m) => got.push(m.payload as Record<string, unknown>));
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 8000);
    channel.subscribe((s) => {
      status = s;
      if (s !== "PENDING") {
        clearTimeout(t);
        resolve();
      }
    });
  });
  return { got, status: () => status, stop: () => client.removeChannel(channel) };
}

const users: TestUser[] = [];
try {
  const [owner, editor, viewer, outsider, linkHolder] = await Promise.all(
    ["Olivia Owner", "Eddie Editor", "Vera Viewer", "Otto Outsider", "Lena Linkholder"].map((n) => createTestUser(n)),
  );
  users.push(owner, editor, viewer, outsider, linkHolder);
  const members: [TestUser, "editor" | "viewer"][] = [[editor, "editor"], [viewer, "viewer"]];

  // --- Delete a group trip while a member watches it ---
  const g = await makeTrip({ owner, members, start, days, group: true, name: "Lisbon crew" });
  const inv = await call(owner, "POST", `/api/trips/${g.trip.id}/invites`, { role: "editor" });
  const token = (inv.json.invite as { token: string } | undefined)?.token ?? "";
  check(inv.status === 200 && token.length === 32, "owner makes an invite link");
  const watch = await listen(g.trip.id, editor);
  check(watch.status() === "SUBSCRIBED", `editor is watching the trip live (${watch.status()})`);

  const del = await call(owner, "DELETE", `/api/trips/${g.trip.id}`);
  check(del.status === 200, `owner deletes the group trip (got ${del.status})`);
  await new Promise((r) => setTimeout(r, 4000));
  check(watch.got.some((m) => m.table === "trips" && m.op === "DELETE"), `the watching member got the delete live (${JSON.stringify(watch.got)})`);
  await watch.stop();

  const rec = await prisma.deletedTrip.findUnique({ where: { id: g.trip.id } });
  check(!!rec && rec.tripName === "Lisbon crew" && rec.organizerFirstName === "Olivia", "the deleted-trip record has the name and organizer");
  check(!!rec && [owner, editor, viewer].every((u) => rec.memberIds.includes(u.id)) && rec.memberIds.length === 3, "it lists everyone who was on it");
  const hash = createHash("sha256").update(token).digest("hex");
  check(!!rec && rec.inviteTokenHashes.length === 1 && rec.inviteTokenHashes[0] === hash && !JSON.stringify(rec).includes(token), "invite kept only as a SHA-256 hash");

  for (const [who, u] of [["editor", editor], ["viewer", viewer], ["owner", owner]] as const) {
    for (const path of [`/trip/${g.trip.id}`, `/group/${g.trip.id}`]) {
      const p = await page(u, path);
      check(p.status === 200 && p.html.includes("This trip was deleted") && p.html.includes("Lisbon crew") && p.html.includes("Olivia deleted"), `${who} on ${path.split("/")[1]} page: This trip was deleted`);
    }
  }
  const eP = await page(editor, `/group/${g.trip.id}`);
  check(eP.html.includes("Plan a new trip") && eP.html.includes("Start a group trip") && eP.html.includes("Go to my trips"), "deleted page has the three buttons");
  const api = await call(editor, "GET", `/api/trips/${g.trip.id}`);
  check(api.status === 404, `the API still says 404 to a former member (got ${api.status})`);

  // --- Outsiders: the same page whatever the trip's state ---
  const live = await makeTrip({ owner, members, start, days, name: "Still here" });
  const outsiderPages: [string, string][] = [];
  for (const [label, id] of [
    ["live trip", live.trip.id],
    ["deleted trip", g.trip.id],
    ["never existed", randomUUID()],
    ["malformed id", "not-a-trip"],
  ] as const) {
    for (const kind of ["trip", "group"]) {
      const p = await page(outsider, `/${kind}/${id}`);
      check(p.status === 200 && p.html.includes("You're not on this trip yet") && !p.html.includes("deleted") && !p.html.includes("Lisbon"), `outsider, ${label}, ${kind} page: not on this trip`);
      outsiderPages.push([`${label} ${kind}`, main(p.html, id)]);
    }
  }
  check(new Set(outsiderPages.map(([, m]) => m)).size === 1, `outsider pages are identical (${new Set(outsiderPages.map(([, m]) => m)).size} variants)`);

  // --- The deleted trip's invite link ---
  const lh = await page(linkHolder, `/join/${token}`);
  check(lh.html.includes("This trip was deleted") && !lh.html.includes("Olivia") && !lh.html.includes("Lisbon crew") && !lh.html.includes("Ask for a new link"), "a link holder who never joined sees only: This trip was deleted");
  const anon = await page(null, `/join/${token}`);
  check(anon.html.includes("This trip was deleted") && !anon.html.includes("Lisbon crew"), "signed out: only This trip was deleted");
  const ed = await page(editor, `/join/${token}`);
  check(ed.html.includes("This trip was deleted") && ed.html.includes("Olivia deleted Lisbon crew"), "a former member's link shows who deleted it");
  const unknown = await page(linkHolder, `/join/${"0".repeat(32)}`);
  check(unknown.html.includes("Ask for a new link") && !unknown.html.includes("deleted"), "an unknown link still says ask for a new link");

  // --- Removed and left ---
  const t = await makeTrip({ owner, members, start, days, group: true, name: "Porto crew" });
  const inv2 = await call(owner, "POST", `/api/trips/${t.trip.id}/invites`, { role: "editor" });
  const token2 = (inv2.json.invite as { token: string }).token;
  check((await call(owner, "DELETE", `/api/trips/${t.trip.id}/members/${viewer.id}`)).status === 200, "owner removes the viewer");
  check((await call(editor, "DELETE", `/api/trips/${t.trip.id}/members/me`)).status === 200, "editor leaves");
  for (const kind of ["trip", "group"]) {
    const r = await page(viewer, `/${kind}/${t.trip.id}`);
    check(r.html.includes("You're no longer on this trip") && r.html.includes("Plan a new trip"), `removed viewer, ${kind} page: no longer on this trip`);
    const l = await page(editor, `/${kind}/${t.trip.id}`);
    check(l.html.includes("You left this trip") && l.html.includes("new invite link"), `editor who left, ${kind} page: You left this trip`);
  }
  const rejoin = await call(editor, "POST", `/api/join/${token2}`);
  check(rejoin.status === 200, `the editor rejoins with a link (got ${rejoin.status})`);
  check((await prisma.tripDeparture.count({ where: { tripId: t.trip.id, userId: editor.id } })) === 0, "rejoining clears the departure");
  const back = await page(editor, `/group/${t.trip.id}`);
  check(back.status === 200 && !back.html.includes("You left this trip"), "the group page opens again");

  // --- A removed person watching gets moved live ---
  const w2 = await listen(t.trip.id, editor);
  check((await call(owner, "DELETE", `/api/trips/${t.trip.id}/members/${editor.id}`)).status === 200, "owner removes the editor while they watch");
  await new Promise((r) => setTimeout(r, 4000));
  check(w2.got.some((m) => m.table === "trip_collaborators"), "the removed member's page got the change live");
  await w2.stop();

} finally {
  for (const u of users) await deleteTestUser(u.id);
  await prisma.deletedTrip.deleteMany({ where: { organizerFirstName: "Olivia", tripName: { in: ["Lisbon crew", "Still here", "Porto crew"] } } });
  await prisma.$disconnect();
}
finish();
