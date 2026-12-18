"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDate, formatLocalDateTime, formatZone } from "@via/core/dates";
import { bookingsForDay, type BookingInfo } from "@via/core/itinerary/booking";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { EventContext } from "@via/core/types";
import type { SwapSuggestion } from "@via/core/weather-swap";
import { DayCard } from "@/components/itinerary/DayCard";
import { CountryMap } from "@/components/itinerary/CountryMap";
import { ItalyMap } from "@/components/itinerary/ItalyMap";
import { useToast } from "@/components/ui/Toast";
import type { DayTalk } from "@/components/itinerary/DayTalk";
import type { DayComment, GroupView } from "@/server/group";
import type { VoteTally } from "@via/core/group";
import type { AltOption, DayFlex, MoveTarget, ReplanPreview, SlotName } from "@/components/itinerary/SlotFlex";

/** Today's date (YYYY-MM-DD) in a zone. */
function dateIn(zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

interface RegenResponse {
  day?: ItineraryDay;
  engine?: string;
  error?: string;
}

/** Stable default, so the live-update sync below doesn't loop. */
const NO_SWAPS: Record<number, SwapSuggestion> = {};

export function ItineraryView({
  tripId,
  initialDays,
  events,
  cityCoords,
  headline,
  mapboxToken = null,
  bookings = {},
  timezones = {},
  readOnly = false,
  group = null,
  swaps = NO_SWAPS,
  canDecideSwaps = !readOnly,
  revision = "",
}: {
  tripId: string;
  initialDays: ItineraryDay[];
  events: EventContext[];
  cityCoords: Record<string, { lat: number; lng: number }>;
  headline: {
    start: string;
    end: string;
    groupSize: number;
    countryName: string;
    countryCode: string;
  };
  /** Mapbox public token, read on the server at request time. */
  mapboxToken?: string | null;
  /** Places that need booking ahead, keyed by experience name. */
  bookings?: Record<string, BookingInfo>;
  /** IANA zone per day number. */
  timezones?: Record<number, string>;
  /** Read-only views (shared links) hide editing controls. */
  readOnly?: boolean;
  /** Votes, comments and day leanings; null hides them (older versions, share pages). */
  group?: GroupView | null;
  /** Weather swaps on offer, by day number (worked out on the server). */
  swaps?: Record<number, SwapSuggestion>;
  /** Editors and the owner answer swaps; viewers only see them (phase 5). */
  canDecideSwaps?: boolean;
  /**
   * Phase 5.7 instant plans: changes when Claude's text replaces the planner's
   * draft in the same version. The days are taken over in place, so the
   * reader keeps their scroll position, open day and map view.
   */
  revision?: string;
}) {
  const { show, toast } = useToast();
  const [days, setDays] = useState<ItineraryDay[]>(initialDays);
  const [seenRevision, setSeenRevision] = useState(revision);
  if (revision !== seenRevision) {
    setSeenRevision(revision);
    setDays(initialDays);
  }
  const [locks, setLocks] = useState<Set<number>>(new Set());
  const [view, setView] = useState<"days" | "map">("days");
  const [showEvents, setShowEvents] = useState(false);
  const [regenDay, setRegenDay] = useState<number | null>(null);
  const [offers, setOffers] = useState(swaps);
  const [swapDay, setSwapDay] = useState<number | null>(null);
  const [votes, setVotes] = useState<Record<string, VoteTally>>(group?.votes ?? {});
  const [comments, setComments] = useState<Record<number, DayComment[]>>(group?.comments ?? {});
  // Live updates (phase 5): the page re-renders with fresh props when someone
  // else changes something; take their votes, comments and swap answers.
  useEffect(() => {
    if (group) {
      setVotes(group.votes);
      setComments(group.comments);
    }
  }, [group]);
  useEffect(() => setOffers(swaps), [swaps]);
  const votable = new Set(group?.votable ?? []);
  const router = useRouter();
  // Each day's "today" in its own zone, worked out after mount (no date math in render).
  const [todayByDay, setTodayByDay] = useState<Record<number, string>>({});
  useEffect(() => {
    const out: Record<number, string> = {};
    for (const d of initialDays) out[d.day_number] = dateIn(timezones[d.day_number] ?? "UTC");
    setTodayByDay(out);
  }, [initialDays, timezones]);

  const slotCall = async <T,>(payload: Record<string, unknown>): Promise<T | null> => {
    try {
      const res = await fetch(`/api/trips/${tripId}/slot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      return data as T;
    } catch (err) {
      show(err instanceof Error ? err.message : "Something went wrong");
      return null;
    }
  };
  const applyDays = (changed: ItineraryDay[]) => {
    const byNumber = new Map(changed.map((d) => [d.day_number, d]));
    setDays((arr) => arr.map((d) => byNumber.get(d.day_number) ?? d));
    router.refresh(); // the version list gains the new version
  };
  const used = useMemo(() => new Set(days.flatMap((d) => [d.morning.activity, d.afternoon.activity, d.evening.activity])), [days]);

  const flexFor = (d: ItineraryDay): DayFlex | null => {
    if (readOnly) return null;
    const today = todayByDay[d.day_number];
    const dayNumber = d.day_number;
    return {
      started: !!today && d.date <= today,
      today: !!today && d.date === today,
      used,
      alternatives: async (slot: SlotName, exclude: string[]) =>
        (await slotCall<{ alternatives: AltOption[] }>({ action: "alternatives", dayNumber, slot, exclude }))?.alternatives ?? null,
      swap: async (slot, to, reason) => {
        const r = await slotCall<{ day: ItineraryDay }>({ action: "swap", dayNumber, slot, to, reason });
        if (r) applyDays([r.day]);
        return !!r;
      },
      redo: async (slot, turnedDown) => {
        const r = await slotCall<{ day: ItineraryDay }>({ action: "redo", dayNumber, slot, turnedDown });
        if (r) applyDays([r.day]);
        return !!r;
      },
      skip: async (slot) => {
        const r = await slotCall<{ day: ItineraryDay; moveTargets: MoveTarget[]; replacements: AltOption[] }>({ action: "skip", dayNumber, slot });
        if (!r) return null;
        applyDays([r.day]);
        return { moveTargets: r.moveTargets, replacements: r.replacements };
      },
      move: async (slot, toDay, toSlot) => {
        const r = await slotCall<{ days: ItineraryDay[] }>({ action: "move", dayNumber, slot, toDay, toSlot });
        if (r) applyDays(r.days);
        return !!r;
      },
      replanPreview: async () => {
        const at = new Date().toISOString();
        const r = await slotCall<{ preview: Omit<ReplanPreview, "at">; at: string }>({ action: "replan", dayNumber, at });
        return r ? { ...r.preview, at: r.at } : null;
      },
      replanAccept: async (at) => {
        const r = await slotCall<{ day: ItineraryDay }>({ action: "replan", dayNumber, at, accept: true });
        if (r) applyDays([r.day]);
        return !!r;
      },
    };
  };

  const vote = async (placeName: string, value: -1 | 0 | 1) => {
    const before = votes[placeName] ?? { up: 0, down: 0, mine: 0 };
    const after = { ...before, mine: value };
    if (before.mine === 1) after.up--;
    if (before.mine === -1) after.down--;
    if (value === 1) after.up++;
    if (value === -1) after.down++;
    setVotes((v) => ({ ...v, [placeName]: after }));
    try {
      const res = await fetch(`/api/trips/${tripId}/votes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeName, value }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Could not vote");
    } catch (err) {
      setVotes((v) => ({ ...v, [placeName]: before }));
      show(err instanceof Error ? err.message : "Could not vote");
    }
  };

  const comment = async (dayNumber: number, body: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/trips/${tripId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayNumber, body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not post");
      const mine: DayComment = {
        id: data.id,
        dayNumber,
        userId: "",
        name: "You",
        image: null,
        body: data.body,
        createdAt: data.createdAt,
        mine: true,
      };
      setComments((c) => ({ ...c, [dayNumber]: [...(c[dayNumber] ?? []), mine] }));
      return true;
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not post");
      return false;
    }
  };

  const deleteComment = async (dayNumber: number, id: string) => {
    if (!window.confirm("Delete this comment?")) return;
    const res = await fetch(`/api/trips/${tripId}/comments/${id}`, { method: "DELETE" });
    if (!res.ok) return show("Could not delete the comment");
    setComments((c) => ({ ...c, [dayNumber]: (c[dayNumber] ?? []).filter((x) => x.id !== id) }));
  };

  const talkFor = (dayNumber: number): DayTalk | null =>
    group
      ? {
          votes,
          votable,
          onVote: (name, value) => void vote(name, value),
          leaning: group.leanings[dayNumber] ?? null,
          comments: comments[dayNumber] ?? [],
          onComment: (body) => comment(dayNumber, body),
          onDeleteComment: (id) => void deleteComment(dayNumber, id),
        }
      : null;
  const dropOffer = (dayNumber: number) =>
    setOffers((prev) => {
      const next = { ...prev };
      delete next[dayNumber];
      return next;
    });

  const acceptSwap = (dayNumber: number) => decideSwap(dayNumber, "accept");
  /** "Keep plan": recorded for the whole trip, so nobody sees the suggestion again. */
  const keepPlan = (dayNumber: number) => decideSwap(dayNumber, "keep");
  const decideSwap = async (dayNumber: number, decision: "accept" | "keep") => {
    const offer = offers[dayNumber];
    if (!offer) return;
    setSwapDay(dayNumber);
    try {
      const res = await fetch(`/api/trips/${tripId}/swap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayNumber, slot: offer.slot, to: offer.to, decision }),
      });
      const data: { day?: ItineraryDay; kept?: boolean; error?: string } = await res.json();
      if (!res.ok || (!data.day && !data.kept)) throw new Error(data.error ?? "Swap failed");
      if (data.day) setDays((arr) => arr.map((d) => (d.day_number === dayNumber ? data.day! : d)));
      dropOffer(dayNumber);
      if (data.day) router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Swap failed");
    } finally {
      setSwapDay(null);
    }
  };

  const tripZone = timezones[days[0]?.day_number ?? 1];
  const zoneLabel = (dayNumber: number, date: string) => {
    const tz = timezones[dayNumber];
    return tz ? formatZone(tz, date) : null;
  };
  const total = days.reduce((s, d) => s + (d.daily_total_cost_usd || 0), 0);
  // Mapbox globe for every country when a token is configured; otherwise the
  // built-in SVG map, which only exists for Italy.
  // If Mapbox refuses the token (e.g. billing), Italy falls back to the built-in map.
  const [mapboxFailed, setMapboxFailed] = useState(false);
  const useMapbox = Boolean(mapboxToken) && !(mapboxFailed && headline.countryCode === "IT");
  const showMap = useMapbox || headline.countryCode === "IT";

  const toggleLock = (dayNumber: number) => {
    setLocks((prev) => {
      const next = new Set(prev);
      if (next.has(dayNumber)) next.delete(dayNumber);
      else next.add(dayNumber);
      return next;
    });
  };

  const regenerate = async (dayNumber: number) => {
    setRegenDay(dayNumber);
    try {
      const res = await fetch(`/api/trips/${tripId}/regenerate-day`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayNumber,
          lockedDayNumbers: [...locks],
          engine: "live",
        }),
      });
      const data: RegenResponse = await res.json();
      if (!res.ok || !data.day) throw new Error(data.error ?? "Regeneration failed");
      setDays((arr) => arr.map((d) => (d.day_number === dayNumber ? data.day! : d)));
      dropOffer(dayNumber);
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Regeneration failed");
    } finally {
      setRegenDay(null);
    }
  };

  return (
    <div className="bg-white">
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1280px] px-6 pb-12 pt-10 md:px-10 md:pb-16">
          {!readOnly && (
            <div className="mb-12 flex flex-wrap gap-x-8 gap-y-2 text-[15px] text-graphite-500">
              <Link href="/plan" className="transition-colors hover:text-ink">
                ← Edit preferences
              </Link>
              <Link href="/globe" className="transition-colors hover:text-ink">
                Back to globe
              </Link>
            </div>
          )}
          <p className="via-label mb-5">Your itinerary</p>
          <h1 className="text-[clamp(44px,7vw,96px)] font-light leading-[0.96] tracking-tightest">
            {headline.countryName}, your way.
          </h1>
          <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line md:grid-cols-4">
            <Stat k="Dates" v={`${formatDate(headline.start)} → ${formatDate(headline.end)}`} />
            <Stat k="Length" v={`${days.length} days`} />
            <Stat k="Travelers" v={String(headline.groupSize)} />
            <Stat k="Est. per person" v={`$${Math.round(total).toLocaleString()}`} />
          </dl>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <p className="font-mono text-[12px] text-graphite-500">
              {tripZone && <>Times are local · {formatZone(tripZone, headline.start)}</>}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {group && (
                <a
                  href={`/api/trips/${tripId}/calendar`}
                  className="inline-flex h-10 items-center gap-2 rounded border border-graphite-200 px-4 text-[15px] transition-colors hover:border-ink"
                >
                  Add to calendar
                </a>
              )}
              {!readOnly && (
                <button
                  onClick={() => setShowEvents(!showEvents)}
                  aria-expanded={showEvents}
                  className="inline-flex h-10 items-center gap-2 rounded border border-graphite-200 px-4 text-[15px] transition-colors hover:border-ink"
                >
                  Live events
                  <span className="rounded bg-emerald px-1.5 font-mono text-[12px] text-white">{events.length}</span>
                </button>
              )}
              {showMap && (
                <div className="inline-flex h-10 rounded border border-graphite-200 p-1" role="tablist" aria-label="View">
                  {([
                    ["days", "Days"],
                    ["map", "Map"],
                  ] as const).map(([v, label]) => (
                    <button
                      key={v}
                      role="tab"
                      aria-selected={view === v}
                      onClick={() => setView(v)}
                      className={`rounded-[2px] px-4 text-[15px] transition-colors ${view === v ? "bg-ink text-white" : "text-graphite-500 hover:text-ink"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {showEvents && (
            <div className="mt-6 rounded bg-linen p-5">
              <p className="via-label mb-4">Events during your dates</p>
              <ul className="divide-y divide-sand">
                {events.map((e) => (
                  <li key={e.id} className="flex justify-between gap-4 py-3 text-[15px]">
                    <span>
                      {e.name} <span className="text-graphite-500">· {e.city}</span>
                      {e.confirmed === false && <span className="ml-2 text-[13px] text-graphite-500">(dates to confirm)</span>}
                    </span>
                    <span className="shrink-0 font-mono text-[13px] text-graphite-500">
                      {e.starts_at && e.timezone
                        ? formatLocalDateTime(e.starts_at, e.timezone)
                        : `${e.start}${e.end !== e.start ? ` → ${e.end}` : ""}`}
                    </span>
                  </li>
                ))}
                {!events.length && <li className="py-3 text-[15px] text-graphite-500">No events during these dates.</li>}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="via-grid bg-linen">
        <div className="mx-auto max-w-[1280px] px-6 py-12 md:px-10 md:py-16">
          {showMap && view === "map" ? (
            useMapbox ? (
              <CountryMap days={days} cityCoords={cityCoords} countryName={headline.countryName} token={mapboxToken!} onFail={() => setMapboxFailed(true)} />
            ) : (
              <ItalyMap days={days} cityCoords={cityCoords} />
            )
          ) : (
            <div className="mx-auto max-w-[920px] space-y-6">
              {days.map((d) => (
                <DayCard
                  key={d.day_number}
                  day={d}
                  locked={locks.has(d.day_number)}
                  onLock={() => toggleLock(d.day_number)}
                  onRegen={() => regenerate(d.day_number)}
                  regenLoading={regenDay === d.day_number}
                  readOnly={readOnly}
                  swap={locks.has(d.day_number) ? null : (offers[d.day_number] ?? null)}
                  onSwap={canDecideSwaps ? () => acceptSwap(d.day_number) : undefined}
                  onDismissSwap={canDecideSwaps ? () => keepPlan(d.day_number) : undefined}
                  swapLoading={swapDay === d.day_number}
                  talk={talkFor(d.day_number)}
                  flex={locks.has(d.day_number) ? null : flexFor(d)}
                  bookings={bookingsForDay(d, bookings)}
                  zoneLabel={
                    timezones[d.day_number] && timezones[d.day_number] !== tripZone
                      ? zoneLabel(d.day_number, d.date)
                      : null
                  }
                />
              ))}
              {days.some((d) => d.weather_note) && (
                <p className="pt-2 text-center text-[13px] text-graphite-500">
                  Weather data by{" "}
                  <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
                    Open-Meteo.com
                  </a>
                </p>
              )}
            </div>
          )}
        </div>
      </section>
      {toast}
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="bg-white px-5 py-4">
      <dt className="via-label">{k}</dt>
      <dd className="mt-2 text-lg tracking-tight">{v}</dd>
    </div>
  );
}

