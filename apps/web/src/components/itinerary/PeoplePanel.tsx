"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { People, Person } from "@/server/people";
import type { InviteRole } from "@via/core/roles";
import { ROLE_LABEL } from "@via/core/roles";
import { useToast } from "@/components/ui/Toast";

const INVITE_COPY: Record<InviteRole, { title: string; blurb: string }> = {
  editor: { title: "Can edit", blurb: "Change preferences, pick routes, redo days, accept swaps" },
  viewer: { title: "Can view", blurb: "See the plan and export it" },
};

/**
 * Who's on the trip. The owner shares invite links (one per role, reset or
 * turned off at any time), changes roles and removes people; everyone else
 * can see the list and leave.
 */
export function PeoplePanel({
  tripId,
  initial,
  linkLife = "24 hours",
}: {
  tripId: string;
  initial: People;
  /** How long a new link lasts: 7 days on a group trip still gathering dates. */
  linkLife?: string;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [people, setPeople] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const owner = people.myRole === "owner";

  const call = async (key: string, url: string, method: string, body?: unknown) => {
    setBusy(key);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      return data;
    } catch (err) {
      show(err instanceof Error ? err.message : "Something went wrong");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const setInvite = async (role: InviteRole, on: boolean) => {
    const data = await call(`invite-${role}`, `/api/trips/${tripId}/invites`, on ? "POST" : "DELETE", { role });
    if (data) setPeople((p) => ({ ...p, invites: { ...(p.invites ?? { editor: null, viewer: null }), [role]: data.invite } }));
  };

  const makeOwner = async (m: Person) => {
    if (!window.confirm(`Make ${m.name} the owner? You'll stay on the trip as an editor, and only they can manage people or delete it.`)) return;
    const data = await call(`owner-${m.userId}`, `/api/trips/${tripId}/owner`, "POST", { userId: m.userId });
    if (data) router.refresh();
  };

  const full = people.members.length >= people.maxPeople;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      show("Link copied");
    } catch {
      show("Copy failed. Select the link and copy it");
    }
  };

  const changeRole = async (m: Person, role: InviteRole) => {
    const data = await call(`role-${m.userId}`, `/api/trips/${tripId}/members/${m.userId}`, "PATCH", { role });
    if (data) setPeople((p) => ({ ...p, members: p.members.map((x) => (x.userId === m.userId ? { ...x, role } : x)) }));
  };

  const remove = async (m: Person) => {
    const leaving = m.isMe;
    if (!window.confirm(leaving ? "Leave this trip? You'll need a new link to rejoin." : `Remove ${m.name} from this trip?`)) return;
    const data = await call(`remove-${m.userId}`, `/api/trips/${tripId}/members/${m.userId}`, "DELETE");
    if (!data) return;
    if (leaving) {
      router.push("/profile");
      router.refresh();
    } else {
      setPeople((p) => ({ ...p, members: p.members.filter((x) => x.userId !== m.userId) }));
    }
  };

  return (
    <section className="border-t border-line bg-white" aria-labelledby="people-heading">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-6 py-12 md:px-10 lg:grid-cols-12 lg:py-16">
        <div className="lg:col-span-5">
          <p className="via-label mb-4">Travelling together</p>
          <h2 id="people-heading" className="text-[32px] font-light leading-tight tracking-tightest">
            People on this trip
          </h2>
          <ul className="mt-6 border-t border-line">
            {people.members.map((m) => (
              <li key={m.userId} className="flex items-center gap-4 border-b border-line py-4">
                <Avatar person={m} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px]">
                    {m.name}
                    {m.isMe && <span className="text-graphite-500"> (you)</span>}
                  </p>
                  {!(owner && m.role !== "owner") && <p className="text-sm text-graphite-500">{ROLE_LABEL[m.role]}</p>}
                </div>
                {owner && m.role === "editor" && (
                  <button
                    onClick={() => void makeOwner(m)}
                    disabled={busy !== null}
                    className="text-sm text-graphite-500 underline-offset-4 hover:text-ink hover:underline disabled:opacity-40"
                  >
                    Make owner
                  </button>
                )}
                {owner && m.role !== "owner" && (
                  <select
                    value={m.role}
                    disabled={busy !== null}
                    onChange={(e) => void changeRole(m, e.target.value as InviteRole)}
                    aria-label={`${m.name}'s role`}
                    className="h-9 rounded border border-graphite-200 bg-white px-2 text-sm"
                  >
                    <option value="editor">Can edit</option>
                    <option value="viewer">Can view</option>
                  </select>
                )}
                {m.role !== "owner" && (owner || m.isMe) && (
                  <button
                    onClick={() => void remove(m)}
                    disabled={busy !== null}
                    className="text-sm text-graphite-500 underline-offset-4 hover:text-ink hover:underline disabled:opacity-40"
                  >
                    {m.isMe ? "Leave" : "Remove"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {people.members.length === 1 && owner && (
            <p className="mt-4 text-sm text-graphite-500">Just you so far. Share a link to plan this trip together.</p>
          )}
          {people.members.length > 1 && (
            <p className="mt-4 text-sm text-graphite-500">
              {people.members.length} of {people.maxPeople} people
              {full ? ". The trip is full, so nobody else can join." : ""}
            </p>
          )}
        </div>

        {owner && people.invites && (
          <div className="lg:col-span-6 lg:col-start-7">
            <p className="via-label mb-4">Invite links</p>
            <p className="text-[15px] text-graphite-600">
              Anyone with a link can join after signing in. Links last {linkLife}. Reset a link to stop the old one working.
            </p>
            <div className="mt-6 space-y-4">
              {(["editor", "viewer"] as const).map((role) => {
                const invite = people.invites?.[role] ?? null;
                const token = invite?.token ?? null;
                const url = token && origin ? `${origin}/join/${token}` : "";
                const working = busy === `invite-${role}`;
                return (
                  <div key={role} className="rounded border border-line p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[15px] font-medium">{INVITE_COPY[role].title}</p>
                      <p className="text-sm text-graphite-500">{INVITE_COPY[role].blurb}</p>
                    </div>
                    {token ? (
                      <>
                        <input
                          readOnly
                          value={url}
                          onFocus={(e) => e.currentTarget.select()}
                          aria-label={`${INVITE_COPY[role].title} invite link`}
                          className="via-field mt-4 w-full font-mono text-[13px]"
                        />
                        <p className="mt-2 text-[13px] text-graphite-500">{expiresIn(invite!.expiresAt)}</p>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                          <button onClick={() => void copy(url)} disabled={!url} className="font-medium text-ink underline underline-offset-4">
                            Copy link
                          </button>
                          <button onClick={() => void setInvite(role, true)} disabled={working} className="text-graphite-500 hover:text-ink">
                            {working ? "Working…" : "Reset link"}
                          </button>
                          <button onClick={() => void setInvite(role, false)} disabled={working} className="text-graphite-500 hover:text-ink">
                            Turn off
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        onClick={() => void setInvite(role, true)}
                        disabled={working}
                        className="mt-4 inline-flex h-10 items-center rounded border border-graphite-200 px-4 text-[15px] transition-colors hover:border-ink disabled:opacity-40"
                      >
                        {working ? "Creating…" : "Create link"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {toast}
    </section>
  );
}

function Avatar({ person }: { person: Person }) {
  if (person.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={person.image} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />;
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linen text-sm font-medium" aria-hidden>
      {person.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function expiresIn(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Expired. Reset it for a new one";
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `Expires in ${Math.floor(hours / 24)} days`;
  return hours >= 1 ? `Expires in ${hours} h` : `Expires in ${Math.max(1, Math.round(ms / 60_000))} min`;
}
