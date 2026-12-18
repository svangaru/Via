"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { countryFlavor, type PrefKey } from "@via/core/constants";
import { daysBetween, formatDate } from "@via/core/dates";
import { GROUP_STAGES, STAGE_LABEL, adjustVotes, datesIn, nameList, rangesFromDays, shareMessage, stageIndex, type DateRange, type VoteState } from "@via/core/group-trip";
import type { PersonalPrefs } from "@via/core/group";
import type { PartOfDay } from "@via/core/types";
import { bookByLabel } from "@via/core/itinerary/booking";
import { BUDGET_LEVELS, budgetLevelInfo, levelTripUsd, tripBudgetLevel, type BudgetLevel } from "@via/core/budget-level";
import type { GroupView } from "@/server/group-trip";
import { AvailabilityCalendar } from "@/components/group/AvailabilityCalendar";
import { FitGlobe } from "@/components/group/FitGlobe";
import { MySliders } from "@/components/itinerary/MySliders";
import { MiniRouteMap } from "@/components/profile/MiniRouteMap";
import { GeneratingScreen } from "@/components/wizard/GeneratingScreen";
import { Button, ButtonLink } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
import { streamPost } from "@/lib/sse-client";
import { useTripLive } from "@/lib/use-trip-live";

type GenEvent =
  | { type: "phase"; message: string; progress: number }
  | { type: "done"; itineraryId: string }
  | { type: "error"; message: string };

const PARTS: PartOfDay[] = ["Morning", "Afternoon", "Evening", "Late night"];
const range = (r: DateRange) => `${formatDate(r.start)} → ${formatDate(r.end)}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** "in 2 days", "in 5 h" or "closed". */
function closesIn(iso: string | null): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Voting has closed";
  const h = Math.round(ms / 3_600_000);
  return h >= 48 ? `Closes in ${Math.round(h / 24)} days` : `Closes in ${Math.max(1, h)} h`;
}

function feedLine(f: GroupView["feed"][number]): string {
  switch (f.kind) {
    case "created":
      return `${f.name} started the trip`;
    case "joined":
      return `${f.name} joined`;
    case "dates_added":
      return `${f.name} added dates`;
    case "deadline_set":
      return `${f.name} asked for dates by ${f.detail ? formatDate(f.detail) : "the deadline"}`;
    case "dates_picked": {
      const [a, b] = (f.detail ?? "").split("|");
      return a && b ? `${f.name} picked ${formatDate(a)} → ${formatDate(b)}` : `${f.name} picked the dates`;
    }
    case "voted":
      return `${f.name} voted for ${f.detail ?? "an option"}`;
    case "destination_picked":
      return `${f.name} picked ${f.detail ?? "the destination"}`;
    case "stage":
      return `${f.name} moved the group to ${STAGE_LABEL[f.detail as keyof typeof STAGE_LABEL] ?? "the next step"}`;
    case "flights_added":
      return `${f.name} added their flights`;
    case "sliders_set":
      return `${f.name} set their preferences`;
    case "routes_ready":
      return `${f.name} shared route options`;
    case "route_picked":
      return `${f.name} picked the route`;
    case "plan_confirmed":
      return `${f.name} confirmed the plan`;
    case "plan_unconfirmed":
      return `${f.name} reopened the plan`;
    case "plan_switched":
      return `${f.name} made another version the plan`;
    case "weather_swapped":
      return `${f.name} swapped a place for the weather${f.detail ? ` (${f.detail})` : ""}`;
    case "weather_kept":
      return `${f.name} kept the plan despite the weather${f.detail ? ` (${f.detail.replace(/ → .*$/, "")})` : ""}`;
    default:
      return f.name;
  }
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function GroupPage({
  initial,
  sliders,
  inviteToken,
  welcome = false,
}: {
  initial: GroupView;
  sliders: { initial: PersonalPrefs | null; base: Record<PrefKey, number>; voices: number };
  inviteToken: string | null;
  /** Just joined from an invite link: say hello and point at this step. */
  welcome?: boolean;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [gen, setGen] = useState<{ progress: number; phase: string } | null>(null);
  const [token, setToken] = useState(inviteToken);
  const [hello, setHello] = useState(welcome);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === "function");
  }, []);

  const id = view.tripId;
  const org = view.isOrganizer;

  // Quick choices (votes, budget) show at once and save in the background, in
  // click order. While any are saving, a reload would show the old answer, so
  // reloads wait; the last save reloads once to pick up everyone else's.
  const saving = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const refresh = async () => {
    const res = await fetch(`/api/trips/${id}/group`, { cache: "no-store" });
    // Phase 5.7: the trip was deleted, or I was removed: the page says which.
    if (res.status === 404) return router.refresh();
    if (!res.ok) return;
    const next = (await res.json()) as GroupView;
    if (saving.current === 0) setView(next);
  };

  const quick: Quick = (body, change) => {
    setView(change);
    saving.current += 1;
    queue.current = queue.current.then(async () => {
      try {
        const res = await fetch(`/api/trips/${id}/group`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          keepalive: true,
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          show(data.error ?? "Could not save that. Try again");
        }
      } catch {
        show("Could not save that. Check your connection");
      } finally {
        saving.current -= 1;
        // Also undoes a choice that failed to save.
        if (saving.current === 0) void refresh();
      }
    });
  };

  // Live updates (phase 5): someone else voted, added dates, commented…
  useTripLive(id, () => void refresh());

  const act = async (key: string, body: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    setBusy(key);
    try {
      const res = await fetch(`/api/trips/${id}/group`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      await refresh();
      return data;
    } catch (err) {
      show(err instanceof Error ? err.message : "Something went wrong");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const copy = async (text: string, done = "Copied") => {
    try {
      await navigator.clipboard.writeText(text);
      show(done);
    } catch {
      show("Copy failed. Select the text and copy it");
    }
  };

  const pickRoute = async (optionId: string) => {
    setGen({ progress: 0.05, phase: "Starting…" });
    try {
      await streamPost<GenEvent>("/api/generate", { tripId: id, engine: "live", optionId }, (ev) => {
        if (ev.type === "phase") setGen({ progress: ev.progress, phase: ev.message });
        else if (ev.type === "done") router.push(`/trip/${id}`);
        else if (ev.type === "error") throw new Error(ev.message);
      });
    } catch (err) {
      setGen(null);
      show(err instanceof Error ? err.message : "Could not write the trip");
    }
  };

  if (gen) return <GeneratingScreen progress={gen.progress} phase={gen.phase} countryName={view.countryName ?? "your trip"} />;

  // People who aren't on the trip can't open /group/<id>, so the organizer always shares a /join link.
  const messageFor = (link: string) =>
    shareMessage({ stage: view.stage, tripName: view.name, link, deadline: view.stage === "dates" ? view.deadline : null, today: view.today, countryName: view.countryName });
  const link = origin ? (token ? `${origin}/join/${token}` : `${origin}/group/${id}`) : "";
  const message = link ? messageFor(link) : "";

  /** Organizer with no live invite link: make one (editor), then copy the message with it. */
  const newInviteMessage = async (): Promise<string> => {
    const res = await fetch(`/api/trips/${id}/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "editor" }),
    });
    const data = await res.json();
    if (!res.ok || !data.invite?.token) throw new Error(data.error ?? "Could not make an invite link");
    setToken(data.invite.token);
    return messageFor(`${origin}/join/${data.invite.token}`);
  };

  const copyMessage = async () => {
    if (token || !org) return copy(message, "Message copied");
    setBusy("invite");
    try {
      const text = newInviteMessage();
      // Safari only allows a clipboard write inside the click, so hand it a pending item.
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) }),
        ]);
        show("Invite link made and message copied");
      } else {
        await copy(await text, "Invite link made and message copied");
      }
    } catch (err) {
      show(err instanceof Error && err.message.startsWith("Could not") ? err.message : "Invite link made. Press Copy message again");
    } finally {
      setBusy(null);
    }
  };
  /** Phones: the system share sheet (Messages, WhatsApp…) with the same message. */
  const shareMessageNow = async () => {
    try {
      let text = message;
      if (!token && org) {
        setBusy("invite");
        text = await newInviteMessage().finally(() => setBusy(null));
      }
      await navigator.share({ text });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      show("Invite link ready. Press Share again");
    }
  };

  const dismissHello = () => {
    setHello(false);
    router.replace(`/group/${id}`, { scroll: false });
  };

  const current = stageIndex(view.stage);

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-12 md:px-10 lg:py-16">
      <header>
        <p className="via-label mb-4">Group trip</p>
        <h1 className="text-[clamp(32px,4.5vw,56px)] font-light leading-[1.02] tracking-tightest">{view.name}</h1>
        <p className="mt-4 text-[17px] text-graphite-600">
          {view.dates ? range(view.dates) : `Some time ${range(view.window)}, ${view.minDays}–${view.maxDays} days`}
          {view.countryName ? ` · ${view.countryName}` : ""} · {view.members.length} {view.members.length === 1 ? "person" : "people"}
        </p>

        <ol className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line md:grid-cols-4" aria-label="Steps">
          {GROUP_STAGES.map((s, i) => (
            <li
              key={s}
              aria-current={i === current ? "step" : undefined}
              className={`px-4 py-3 text-[15px] ${i === current ? "bg-ink text-white" : i < current ? "bg-linen text-ink" : "bg-white text-graphite-500"}`}
            >
              <span className="font-mono text-[12px] opacity-70">0{i + 1}</span> {STAGE_LABEL[s]}
              {i < current && <span className="sr-only"> (done)</span>}
            </li>
          ))}
        </ol>

        {hello && (
          <div role="status" className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded bg-ink px-5 py-4 text-white">
            <p className="text-[16px]">
              <span className="font-medium">You&apos;re in.</span>{" "}
              {view.stage === "dates"
                ? "Start by marking the days you're free below."
                : view.stage === "destination"
                  ? "Vote below on where the group goes."
                  : view.stage === "preferences"
                    ? "Set your preferences and add your flights below."
                    : "Pick your favourite route below."}
            </p>
            <button type="button" onClick={dismissHello} className="text-sm text-graphite-200 underline underline-offset-4 hover:text-white">
              Got it
            </button>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-start justify-between gap-6 rounded border border-line p-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-graphite-500">Paste this in your group chat</p>
            <p className="mt-1 break-words text-[15px]">{message || "…"}</p>
            {!token && org && (
              <p className="mt-2 text-sm text-graphite-500">Copy message makes an invite link, so people who aren&apos;t on the trip yet can join from it.</p>
            )}
            {!org && (
              <p className="mt-2 text-sm text-graphite-500">This link works for people already on the trip. Ask the organizer for an invite link to add someone new.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="sm" variant="outline" disabled={!message || busy === "invite"} onClick={() => void copyMessage()}>
              {busy === "invite" ? "Making link…" : "Copy message"}
            </Button>
            {canShare && (
              <Button size="sm" variant="outline" disabled={!message || busy === "invite"} onClick={() => void shareMessageNow()}>
                Share
              </Button>
            )}
            {org && current < GROUP_STAGES.length - 1 && (
              <Button size="sm" variant="primary" arrow disabled={busy !== null} onClick={() => void act("advance", { action: "advance" })}>
                {busy === "advance" ? "Moving on…" : `Move to ${STAGE_LABEL[GROUP_STAGES[current + 1]]}`}
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <section className="min-w-0 lg:col-span-8">
          {view.stage === "dates" && <DatesStep view={view} busy={busy} act={act} copy={copy} link={link} />}
          {view.stage === "destination" && <DestinationStep view={view} busy={busy} act={act} quick={quick} />}
          {(view.stage === "preferences" || view.stage === "plan") && (
            <>
              {view.stage === "plan" && <PlanStep view={view} busy={busy} act={act} quick={quick} onPick={pickRoute} />}
              <PreferencesStep view={view} busy={busy} act={act} quick={quick} sliders={sliders} />
            </>
          )}
        </section>
        <aside className="lg:col-span-4">
          <GroupTalk view={view} onChange={refresh} show={show} />
        </aside>
      </div>
      {toast}
    </div>
  );
}

type Act = (key: string, body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
/** Shows a change at once and saves it in the background; never blocks the page. */
type Quick = (body: Record<string, unknown>, change: (v: GroupView) => GroupView) => void;

/** My votes and the tally after adding or taking back my vote for `choice`. */
function toggled<T extends { myVotes: string[]; votes: VoteState }>(x: T, choice: string, on: boolean): T {
  return {
    ...x,
    myVotes: on ? [...x.myVotes.filter((c) => c !== choice), choice] : x.myVotes.filter((c) => c !== choice),
    votes: adjustVotes(x.votes, choice, on ? 1 : -1),
  };
}

// ── Dates ───────────────────────────────────────────────────────────────────

function DatesStep({
  view,
  busy,
  act,
  copy,
  link,
}: {
  view: GroupView;
  busy: string | null;
  act: Act;
  copy: (text: string, done?: string) => Promise<void>;
  link: string;
}) {
  const org = view.isOrganizer;
  const [mine, setMine] = useState(() => new Set(view.myRanges.flatMap(datesIn)));
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<"mine" | "heat">(view.myRanges.length ? "heat" : "mine");
  const [focus, setFocus] = useState<DateRange | null>(view.dateOptions[0] ?? null);
  const [custom, setCustom] = useState<DateRange>({ start: view.window.start, end: view.window.start });
  const [deadline, setDeadline] = useState(view.deadline ?? "");
  const heat = useMemo(() => new Map(view.heat.map((h) => [h.date, h])), [view.heat]);

  const toggle = (days: string[], on: boolean) => {
    setMine((s) => {
      const next = new Set(s);
      for (const d of days) {
        if (on) next.add(d);
        else next.delete(d);
      }
      return next;
    });
    setDirty(true);
  };
  const save = async () => {
    const ok = await act("availability", { action: "availability", ranges: rangesFromDays(mine) });
    if (ok) {
      setDirty(false);
      setMode("heat");
    }
  };
  const answered = view.members.filter((m) => m.answered).length;
  const nudge = link ? `Still need your dates for ${view.name}${view.deadline ? ` by ${formatDate(view.deadline)}` : ""}: ${link}` : "";

  return (
    <div>
      <h2 className="text-[28px] font-light tracking-tightest">When can everyone go?</h2>
      <p className="mt-2 text-[15px] text-graphite-600">
        Mark every day you could be away between {formatDate(view.window.start)} and {formatDate(view.window.end)}. Shift-click to fill a stretch.
        {view.deadline && ` Dates by ${formatDate(view.deadline)}.`}
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist">
        {(["mine", "heat"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`h-10 rounded border px-4 text-[15px] ${mode === m ? "border-ink bg-ink text-white" : "border-graphite-200 hover:border-ink"}`}
          >
            {m === "mine" ? "Your days" : `Everyone (${answered} of ${view.members.length})`}
          </button>
        ))}
      </div>

      <div className="mt-6">
        <AvailabilityCalendar window={view.window} mode={mode} selected={mine} onToggle={toggle} heat={heat} highlight={mode === "heat" ? focus : null} />
      </div>

      {mode === "mine" && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={!dirty || busy !== null} onClick={() => void save()}>
            {busy === "availability" ? "Saving…" : "Save my dates"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => toggle(datesIn(view.window), true)}>
            I&apos;m free the whole time
          </Button>
          <Button variant="outline" size="sm" onClick={() => toggle([...mine], false)}>
            Clear
          </Button>
          <span className="text-sm text-graphite-500">{plural(mine.size, "day")} marked</span>
        </div>
      )}

      <div className="mt-12">
        <h3 className="text-[20px] font-light tracking-tightest">Best dates so far</h3>
        {view.dateOptions.length === 0 ? (
          <p className="mt-2 text-[15px] text-graphite-500">Options show up once someone adds their dates.</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {view.dateOptions.map((o, i) => (
              <li key={o.start} className={`rounded border p-4 ${focus?.start === o.start ? "border-ink" : "border-line"}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button className="text-left" onClick={() => setFocus(o)}>
                    <p className="text-[15px] font-medium">
                      {i + 1}. {range(o)} <span className="font-normal text-graphite-500">· {plural(o.days, "day")}</span>
                    </p>
                    <p className="mt-1 text-sm text-graphite-600">
                      {o.cantMakeNames.length === 0
                        ? `Everyone who answered can make it (${o.canMake.length})`
                        : `${o.canMake.length} can make all of it. Can't: ${nameList(o.cantMakeNames)}`}
                    </p>
                  </button>
                  {org && (
                    <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void act("pickDates", { action: "pickDates", start: o.start, end: o.end })}>
                      Pick these dates
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-12 grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-[20px] font-light tracking-tightest">Waiting on</h3>
          {view.missing.length === 0 ? (
            <p className="mt-2 text-[15px] text-graphite-600">Everyone has added their dates.</p>
          ) : (
            <>
              <p className="mt-2 text-[15px] text-graphite-600">{nameList(view.missing)}</p>
              <Button className="mt-3" size="sm" variant="outline" disabled={!nudge} onClick={() => void copy(nudge, "Nudge copied")}>
                Copy a nudge
              </Button>
            </>
          )}
        </div>
        {org && (
          <div>
            <h3 className="text-[20px] font-light tracking-tightest">Organizer</h3>
            <label className="mt-3 block text-sm text-graphite-500">
              Ask for dates by
              <div className="mt-1 flex gap-2">
                <input type="date" min={view.today} value={deadline} onChange={(e) => setDeadline(e.target.value)} className="via-field flex-1" />
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act("deadline", { action: "deadline", date: deadline || null })}>
                  {deadline ? "Set" : "Clear"}
                </Button>
              </div>
            </label>
            <p className="mt-5 text-sm text-graphite-500">Or pick any dates yourself, even if someone never answered</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <input type="date" aria-label="Start" min={view.window.start} max={view.window.end} value={custom.start} onChange={(e) => setCustom((c) => ({ ...c, start: e.target.value }))} className="via-field" />
              <input type="date" aria-label="End" min={custom.start} max={view.window.end} value={custom.end} onChange={(e) => setCustom((c) => ({ ...c, end: e.target.value }))} className="via-field" />
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null || custom.end < custom.start || daysBetween(custom.start, custom.end) < 2}
                onClick={() => void act("pickDates", { action: "pickDates", ...custom })}
              >
                Pick
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Destination ─────────────────────────────────────────────────────────────

function DestinationStep({ view, busy, act, quick }: { view: GroupView; busy: string | null; act: Act; quick: Quick }) {
  const d = view.destination;
  const org = view.isOrganizer;
  const closed = !!d.closesAt && new Date(d.closesAt).getTime() <= Date.now();
  const [closeAt, setCloseAt] = useState("");
  const votesFor = (code: string) => d.votes.counts.find((c) => c.choice === code)?.votes ?? 0;
  const ordered = d.fits.length ? d.fits.map((f) => f.code) : d.candidates;
  const vote = (code: string) => {
    if (closed) return;
    const on = !d.myVotes.includes(code);
    quick({ action: "vote", topic: "destination", choice: code, on }, (v) => ({ ...v, destination: toggled(v.destination, code, on) }));
  };

  return (
    <div>
      <h2 className="text-[28px] font-light tracking-tightest">Where should we go?</h2>
      <p className="mt-2 text-[15px] text-graphite-600">
        {view.dates && `${range(view.dates)}. `}Green countries suit those dates best: places in season, festivals and the usual weather. Vote for every
        country you&apos;d be happy with; the one with the most votes goes. {org ? "You decide on a tie or when the vote stalls." : "The organizer decides on a tie."}
      </p>
      <div className="mt-6">
        <FitGlobe fits={d.fits} candidates={d.candidates} selected={d.myVotes} onPick={closed ? undefined : (c) => vote(c)} />
      </div>
      <p className="mt-3 text-sm text-graphite-500">
        {closesIn(d.closesAt) ?? "Open until the organizer decides"}
        {d.votes.tie && " · It's a tie"}
        {d.votes.leader && ` · ${countryFlavor(d.votes.leader).name} is ahead`}
      </p>

      <ul className="mt-6 grid gap-3 md:grid-cols-2">
        {ordered.map((code) => {
          const fit = d.fits.find((f) => f.code === code);
          const mine = d.myVotes.includes(code);
          const n = votesFor(code);
          return (
            <li key={code} className={`rounded border p-4 ${mine ? "border-emerald" : "border-line"}`}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-medium">
                  {countryFlavor(code).flag} {countryFlavor(code).name}
                </p>
                {fit && (
                  <span className={`font-mono text-[12px] ${fit.level === "suits" ? "text-emerald-600" : "text-graphite-500"}`}>
                    {fit.level === "suits" ? "Suits the dates" : fit.level === "fair" ? "Fair" : "Not ideal"}
                  </span>
                )}
              </div>
              {fit && fit.reasons.length > 0 && <p className="mt-1 text-sm text-graphite-600">{fit.reasons.join(" · ")}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button size="sm" variant={mine ? "primary" : "outline"} disabled={closed} aria-pressed={mine} onClick={() => vote(code)}>
                  {mine ? "Voted ✓" : "Vote"}
                </Button>
                <span className="font-mono text-[13px] tabular-nums text-graphite-600">{plural(n, "vote")}</span>
                {org && (
                  <button
                    className="ml-auto text-sm text-graphite-500 underline-offset-4 hover:text-ink hover:underline"
                    disabled={busy !== null}
                    onClick={() => {
                      if (window.confirm(`Go with ${countryFlavor(code).name}? This ends the vote.`)) void act("decide", { action: "decideDestination", country: code });
                    }}
                  >
                    Decide: {countryFlavor(code).name}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {org && (
        <div className="mt-8 flex flex-wrap items-end gap-2">
          <label className="text-sm text-graphite-500">
            Close the vote at
            <input type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} className="via-field mt-1 block" />
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void act("closes", { action: "closes", topic: "destination", at: closeAt ? new Date(closeAt).toISOString() : null })}
          >
            {closeAt ? "Set closing time" : "Keep it open"}
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Preferences and flights ─────────────────────────────────────────────────

function PreferencesStep({
  view,
  busy,
  act,
  quick,
  sliders,
}: {
  view: GroupView;
  busy: string | null;
  act: Act;
  quick: Quick;
  sliders: { initial: PersonalPrefs | null; base: Record<PrefKey, number>; voices: number };
}) {
  const f = view.flights;
  const mine = f.mine;
  const [form, setForm] = useState({
    homeAirport: f.myHomeAirport ?? "",
    arrivalAirport: mine?.arrivalAirport ?? f.groupAirport ?? "",
    arrivalTime: (mine?.arrivalTime ?? "") as PartOfDay | "",
    arrivalFlight: mine?.arrivalFlight ?? "",
    departureTime: (mine?.departureTime ?? "") as PartOfDay | "",
    departureFlight: mine?.departureFlight ?? "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((x) => ({ ...x, [k]: e.target.value }));
  const save = () =>
    act("flights", {
      action: "flights",
      ...form,
      homeAirport: form.homeAirport.trim().toUpperCase(),
      arrivalAirport: form.arrivalAirport.trim().toUpperCase(),
      arrivalTime: form.arrivalTime || null,
      departureTime: form.departureTime || null,
    });

  return (
    <div className={view.stage === "plan" ? "mt-16 border-t border-line pt-12" : ""}>
      <h2 className="text-[28px] font-light tracking-tightest">Your preferences and flights</h2>
      <p className="mt-2 text-[15px] text-graphite-600">
        Set what you&apos;d like to do; everyone&apos;s sliders are blended. Add when you land and leave, and Day 1 starts once the last person is in.
      </p>
      <BudgetCard view={view} quick={quick} />

      {view.dates && f.findFlightsUrl && (
        <a href={f.findFlightsUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex text-[15px] font-medium underline underline-offset-4">
          Find flights on Google Flights{f.myHomeAirport ? ` from ${f.myHomeAirport}` : ""} ↗
        </a>
      )}

      <div className="mt-8 rounded border border-line p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-graphite-500">
            Home airport (saved on your profile)
            <input value={form.homeAirport} onChange={set("homeAirport")} maxLength={3} placeholder="JFK" className="via-field mt-1 w-full uppercase" />
          </label>
          <label className="block text-sm text-graphite-500">
            Landing at
            <input value={form.arrivalAirport} onChange={set("arrivalAirport")} maxLength={3} placeholder={f.groupAirport ?? "FCO"} className="via-field mt-1 w-full uppercase" />
          </label>
          <label className="block text-sm text-graphite-500">
            You land (Day 1)
            <select value={form.arrivalTime} onChange={set("arrivalTime")} className="via-field mt-1 w-full">
              <option value="">Not sure yet</option>
              {PARTS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-graphite-500">
            Flight in (optional)
            <input value={form.arrivalFlight} onChange={set("arrivalFlight")} maxLength={16} placeholder="AZ609" className="via-field mt-1 w-full" />
          </label>
          <label className="block text-sm text-graphite-500">
            You fly out (last day)
            <select value={form.departureTime} onChange={set("departureTime")} className="via-field mt-1 w-full">
              <option value="">Not sure yet</option>
              {PARTS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-graphite-500">
            Flight out (optional)
            <input value={form.departureFlight} onChange={set("departureFlight")} maxLength={16} className="via-field mt-1 w-full" />
          </label>
        </div>
        <Button className="mt-5" variant="primary" disabled={busy !== null} onClick={() => void save()}>
          {busy === "flights" ? "Saving…" : "Save my flights"}
        </Button>
      </div>

      {(f.people.length > 0 || f.elsewhere.length > 0) && (
        <div className="mt-8">
          <h3 className="text-[20px] font-light tracking-tightest">Everyone&apos;s flights</h3>
          {f.timing && (
            <p className="mt-2 text-[15px] text-graphite-600">
              Group plans start in the {f.timing.arrivalTime.toLowerCase()} of Day 1 ({nameList(f.timing.lastIn)} land{f.timing.lastIn.length > 1 ? "" : "s"} last)
              and end by the {f.timing.departureTime.toLowerCase()} of the last day ({nameList(f.timing.firstOut)} leave{f.timing.firstOut.length > 1 ? "" : "s"} first).
              {f.timing.early.length > 0 && ` ${nameList(f.timing.early)} get a light suggestion while they wait.`}
            </p>
          )}
          {f.elsewhere.map((e) => (
            <p key={e.name} className="mt-2 rounded bg-linen px-3 py-2 text-sm">
              {e.name} lands at {e.airport}
              {e.city ? ` (${e.city})` : ""}, not {f.groupAirport}. They&apos;ll need to get to the group&apos;s first city.
            </p>
          ))}
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-graphite-500">
              <tr>
                <th className="py-2 font-normal">Who</th>
                <th className="py-2 font-normal">From</th>
                <th className="py-2 font-normal">Lands</th>
                <th className="py-2 font-normal">Leaves</th>
              </tr>
            </thead>
            <tbody>
              {f.people.map((p) => (
                <tr key={p.userId} className="border-t border-line">
                  <td className="py-2">{p.name}</td>
                  <td className="py-2 font-mono">{p.homeAirport ?? "—"}</td>
                  <td className="py-2">
                    {p.arrivalTime ?? "—"}
                    {p.arrivalAirport ? ` · ${p.arrivalAirport}` : ""}
                    {p.arrivalFlight ? ` · ${p.arrivalFlight}` : ""}
                  </td>
                  <td className="py-2">
                    {p.departureTime ?? "—"}
                    {p.departureFlight ? ` · ${p.departureFlight}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="-mx-6 mt-8 md:-mx-10">
        <MySliders tripId={view.tripId} initial={sliders.initial} base={sliders.base} voices={sliders.voices} />
      </div>
    </div>
  );
}

// ── Budget ──────────────────────────────────────────────────────────────────

/**
 * Each person picks the most they're comfortable spending; the group sees
 * only the lowest level (never whose it is). The organizer picks the trip's
 * level, which starts at what everyone can afford.
 */
function BudgetCard({ view, quick }: { view: GroupView; quick: Quick }) {
  const b = view.budget;
  const withLevel = (x: GroupView["budget"], chosen: BudgetLevel | null): GroupView["budget"] => {
    const level = tripBudgetLevel(chosen, x.affordable);
    return { ...x, chosen, level, perPersonUsd: level && x.days ? levelTripUsd(level, x.days) : null };
  };
  const pickMine = (level: BudgetLevel | null) =>
    quick({ action: "myBudget", level }, (v) => ({ ...v, budget: { ...v.budget, mine: level } }));
  const pickTrip = (level: BudgetLevel | null) =>
    quick({ action: "tripBudget", level }, (v) => ({ ...v, budget: withLevel(v.budget, level) }));
  const label = (k: BudgetLevel | null) => (k ? budgetLevelInfo(k).label : null);
  const pill = (on: boolean) =>
    `rounded border px-3 py-2 text-left text-[15px] transition-colors disabled:opacity-50 ${
      on ? "border-ink bg-ink text-white" : "border-graphite-200 hover:border-ink"
    }`;
  const usd = (n: number) => `$${n.toLocaleString()}`;
  return (
    <div className="mt-8 rounded border border-line p-5">
      <p className="via-label">Budget</p>
      <p className="mt-2 text-[15px] text-graphite-600">
        The most you&apos;re comfortable spending per day, per person (stays, food and sights; flights apart). The group only sees the lowest answer, not whose it is.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        {BUDGET_LEVELS.map((l) => (
          <button
            key={l.key}
            onClick={() => pickMine(b.mine === l.key ? null : l.key)}
            className={pill(b.mine === l.key)}
            aria-pressed={b.mine === l.key}
            title={l.blurb}
          >
            <span className="block">{l.label}</span>
            <span className={`block font-mono text-[13px] ${b.mine === l.key ? "text-graphite-200" : "text-graphite-500"}`}>
              ~{usd(l.perDayUsd)}/day
            </span>
          </button>
        ))}
      </div>
      <p className="mt-4 text-[15px]">
        {b.affordable ? (
          <>
            Everyone can afford: <span className="font-medium">{label(b.affordable)}</span>{" "}
            <span className="text-graphite-600">
              ({b.answered} of {b.people} {b.people === 1 ? "person" : "people"} answered)
            </span>
          </>
        ) : (
          <span className="text-graphite-600">Nobody has picked a budget yet.</span>
        )}
      </p>
      {b.level && (
        <p className="mt-1 text-[15px] text-graphite-600">
          Trip budget: {label(b.level)}
          {b.chosen ? " (the organizer's pick)" : " (what everyone can afford)"}
          {b.perPersonUsd !== null && b.days !== null ? `, about ${usd(b.perPersonUsd)} each for ${b.days} days before flights.` : "."}
          {view.myCost && view.myCost.flightUsd !== null ? ` Your flights: about ${usd(view.myCost.flightUsd)}.` : ""}
        </p>
      )}
      {view.isOrganizer && (
        <label className="mt-4 block text-sm text-graphite-500">
          Trip budget level (you decide; the planner uses it)
          <select
            value={b.chosen ?? ""}
            onChange={(e) => pickTrip((e.target.value || null) as BudgetLevel | null)}
            className="via-field mt-1 block w-full sm:w-auto"
          >
            <option value="">{b.affordable ? `What everyone can afford (${label(b.affordable)})` : "What everyone can afford"}</option>
            {BUDGET_LEVELS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label} (~{usd(l.perDayUsd)}/day)
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

// ── Plan ────────────────────────────────────────────────────────────────────

function PlanStep({ view, busy, act, quick, onPick }: { view: GroupView; busy: string | null; act: Act; quick: Quick; onPick: (optionId: string) => void }) {
  const org = view.isOrganizer;
  const r = view.routes;
  const closed = !!r?.closesAt && new Date(r.closesAt).getTime() <= Date.now();
  const [closeAt, setCloseAt] = useState("");

  if (view.hasItinerary) {
    return (
      <div className="rounded border border-line p-6">
        <h2 className="text-[28px] font-light tracking-tightest">The trip is planned.</h2>
        {view.myCost && (
          <p className="mt-3 text-[15px] text-graphite-600">
            Your share: about ${view.myCost.tripUsd.toLocaleString()} for the trip
            {view.myCost.flightUsd !== null
              ? ` plus about $${view.myCost.flightUsd.toLocaleString()} for your flights, so roughly $${view.myCost.totalUsd.toLocaleString()} in all.`
              : ". Add your home airport for a flight estimate."}
          </p>
        )}
        {view.alerts && view.alerts.swaps.length > 0 && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="via-label mb-2">Weather</p>
            <ul className="space-y-1.5 text-[15px]">
              {view.alerts.swaps.map((s) => (
                <li key={s.dayNumber}>
                  {s.alert === "rain" ? "Rain likely" : "Very hot"} on day {s.dayNumber}: Via suggests {s.to} instead of {s.from} in the {s.slot}.
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-graphite-500">
              {view.myRole === "viewer" ? "An editor or the organizer decides on the trip page." : "Swap it or keep the plan on the trip page."}
            </p>
          </div>
        )}
        {view.alerts && view.alerts.bookBy.length > 0 && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="via-label mb-2">Book soon</p>
            <ul className="space-y-1.5 text-[15px]">
              {view.alerts.bookBy.map((b) => (
                <li key={`${b.dayNumber}-${b.name}`}>
                  <span className={b.daysLeft <= 2 ? "font-medium" : ""}>{bookByLabel(b.daysLeft)}</span>:{" "}
                  {b.url ? (
                    <a href={b.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                      {b.name} ↗
                    </a>
                  ) : (
                    b.name
                  )}{" "}
                  <span className="text-graphite-600">(day {b.dayNumber}, book by {formatDate(b.bookBy)})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-5">
          <ButtonLink href={`/trip/${view.tripId}`} variant="primary" arrow>
            See the trip
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-[28px] font-light tracking-tightest">Pick a route</h2>
      <p className="mt-2 text-[15px] text-graphite-600">
        {org
          ? "Open the planner to set the budget and style, then share three routes here. Everyone votes for the routes they like; you make the final pick and Via writes that one."
          : "The organizer shares three routes here. Vote for every route you like; they make the final pick."}
      </p>
      {org && (
        <div className="mt-5">
          <ButtonLink href={`/plan?trip=${view.tripId}`} variant={r ? "outline" : "primary"} arrow>
            {r ? "Make new routes" : "Open the planner"}
          </ButtonLink>
        </div>
      )}
      {r && (
        <>
          <p className="mt-6 text-sm text-graphite-500">
            {closesIn(r.closesAt) ?? "Open until the organizer picks"}
            {r.votes.tie && " · It's a tie"}
          </p>
          <div className={`mt-4 grid gap-5 ${r.options.length >= 3 ? "xl:grid-cols-3" : ""} md:grid-cols-2`}>
            {r.options.map(({ id, card }) => {
              const n = r.votes.counts.find((c) => c.choice === id)?.votes ?? 0;
              const mine = r.myVotes.includes(id);
              return (
                <article key={id} className={`flex flex-col border ${mine ? "border-emerald" : "border-line"}`}>
                  <MiniRouteMap stops={card.stops} sizes="(min-width: 1280px) 300px, 50vw" className="w-full" />
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-[15px] font-medium leading-snug">
                      {card.stops
                        .map((s) => s.city)
                        .filter((c, j, all) => j === 0 || all[j - 1] !== c)
                        .join(" → ")}
                    </p>
                    <ul className="mt-3 space-y-1 text-sm text-graphite-600">
                      {card.stops
                        .filter((s) => s.nights > 0)
                        .map((s, j) => (
                          <li key={`${s.city}-${j}`}>
                            {s.city}: {plural(s.nights, "night")}
                          </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-sm text-graphite-500">
                      {card.moves === 0 ? "One base" : `${plural(card.moves, "move")}, about ${Math.round(card.travelHours)} h travel`} · ~$
                      {card.estCostUsd.toLocaleString()} per person
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-3 pt-5">
                      <Button
                        size="sm"
                        variant={mine ? "primary" : "outline"}
                        disabled={closed}
                        aria-pressed={mine}
                        onClick={() =>
                          quick({ action: "vote", topic: "route", choice: id, on: !mine }, (v) =>
                            v.routes ? { ...v, routes: toggled(v.routes, id, !mine) } : v,
                          )
                        }
                      >
                        {mine ? "Voted ✓" : "Vote"}
                      </Button>
                      <span className="font-mono text-[13px] tabular-nums text-graphite-600">{plural(n, "vote")}</span>
                      {org && (
                        <Button size="sm" variant="ink" className="ml-auto" disabled={busy !== null} onClick={() => onPick(id)}>
                          Pick this route
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {org && (
            <div className="mt-6 flex flex-wrap items-end gap-2">
              <label className="text-sm text-graphite-500">
                Close the vote at
                <input type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} className="via-field mt-1 block" />
              </label>
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => void act("closes", { action: "closes", topic: "route", at: closeAt ? new Date(closeAt).toISOString() : null })}
              >
                {closeAt ? "Set closing time" : "Keep it open"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Feed and comments ───────────────────────────────────────────────────────

function GroupTalk({ view, onChange, show }: { view: GroupView; onChange: () => Promise<void>; show: (m: string) => void }) {
  const [body, setBody] = useState("");
  const [allFeed, setAllFeed] = useState(false);
  const feed = allFeed ? view.feed : view.feed.slice(0, 10);
  const [sending, setSending] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    const res = await fetch(`/api/trips/${view.tripId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dayNumber: 0, body }),
    });
    setSending(false);
    if (!res.ok) return show((await res.json()).error ?? "Could not post");
    setBody("");
    await onChange();
  };
  const remove = async (id: string) => {
    const res = await fetch(`/api/trips/${view.tripId}/comments/${id}`, { method: "DELETE" });
    if (!res.ok) return show("Could not delete");
    await onChange();
  };

  return (
    <div className="space-y-10">
      <div>
        <p className="via-label mb-3">Comments</p>
        <ul className="space-y-3">
          {view.comments.map((c) => (
            <li key={c.id} className="text-[15px]">
              <p>
                <span className="font-medium">{c.name}</span> <span className="text-sm text-graphite-500">{when(c.createdAt)}</span>
              </p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-graphite-600">{c.body}</p>
              {c.mine && (
                <button onClick={() => void remove(c.id)} className="text-[13px] text-graphite-500 hover:text-ink">
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={send} className="mt-4">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Say something to the group"
            className="via-field w-full resize-y py-2"
            aria-label="Comment"
          />
          <Button className="mt-2" size="sm" variant="outline" disabled={sending || !body.trim()}>
            {sending ? "Posting…" : "Post"}
          </Button>
        </form>
      </div>
      <div>
        <p className="via-label mb-3">Activity</p>
        <ul className="space-y-2 border-l border-line pl-4">
          {feed.map((f) => (
            <li key={f.id} className="text-sm">
              <p>{feedLine(f)}</p>
              <p className="text-[12px] text-graphite-500">{when(f.createdAt)}</p>
            </li>
          ))}
        </ul>
        {view.feed.length > feed.length && (
          <button onClick={() => setAllFeed(true)} className="mt-3 text-sm text-graphite-500 underline-offset-4 hover:text-ink hover:underline">
            Show all {view.feed.length}
          </button>
        )}
      </div>
    </div>
  );
}
