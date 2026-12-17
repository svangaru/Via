"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate } from "@via/core/dates";
import type { ItineraryDay, SlotAlternate } from "@via/core/itinerary/schema";

export type SlotName = "morning" | "afternoon" | "evening";

export interface AltOption extends SlotAlternate {
  distanceKm?: number | null;
}

export interface MoveTarget {
  dayNumber: number;
  date: string;
  slot: SlotName;
}

export interface ReplanPreview {
  at: string;
  changes: { slot: SlotName; before: string; after: string; kind: "kept" | "moved" | "dropped" | "freed" }[];
  dropped: string[];
  keptBooked: string[];
}

/** What a day card needs to offer slot changes (phase 5.5). Null hides them (viewers, old versions, share pages). */
export interface DayFlex {
  /** The day has started in its own zone ("I missed this" makes sense). */
  started: boolean;
  /** It's this day now in its zone (re-plan the rest of today). */
  today: boolean;
  /** Places already in the trip (stored backups that became trip places are hidden). */
  used: Set<string>;
  alternatives: (slot: SlotName, exclude: string[]) => Promise<AltOption[] | null>;
  swap: (slot: SlotName, to: string, reason: "didnt_want" | "missed") => Promise<boolean>;
  redo: (slot: SlotName, turnedDown: string[]) => Promise<boolean>;
  skip: (slot: SlotName) => Promise<{ moveTargets: MoveTarget[]; replacements: AltOption[] } | null>;
  move: (slot: SlotName, toDay: number, toSlot: SlotName) => Promise<boolean>;
  replanPreview: () => Promise<ReplanPreview | null>;
  replanAccept: (at: string) => Promise<boolean>;
}

const small = "h-9 rounded border border-graphite-200 px-3 text-[14px] text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40";
const primary = "h-9 rounded bg-ink px-3 text-[14px] text-white transition-opacity disabled:opacity-40";

function AltList({ options, busy, onPick }: { options: AltOption[]; busy: boolean; onPick: (name: string) => void }) {
  if (options.length === 0) return <p className="text-sm text-graphite-500">Nothing else in the catalog suits this slot.</p>;
  return (
    <ul className="divide-y divide-sand">
      {options.map((a) => (
        <li key={a.name} className="flex flex-wrap items-start justify-between gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">{a.name}</p>
            {a.description && <p className="mt-0.5 line-clamp-2 text-sm text-graphite-600">{a.description}</p>}
            <p className="mt-1 font-mono text-[12px] tabular-nums text-graphite-500">
              ${Math.round(a.cost_usd)} · {a.hours}h{a.distanceKm != null ? ` · ${a.distanceKm} km away` : ""}
            </p>
          </div>
          <button className={primary} disabled={busy} onClick={() => onPick(a.name)}>
            Use this
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Change, "Something else" and "I missed this" for one slot. */
export function SlotControls({
  day,
  slot,
  label,
  flex,
}: {
  day: ItineraryDay;
  slot: SlotName;
  label: string;
  flex: DayFlex;
}) {
  const current = day[slot];
  const [mode, setMode] = useState<"closed" | "change" | "missed">("closed");
  const [busy, setBusy] = useState(false);
  const stored = (day.alternates?.[slot] ?? []).filter((a) => !flex.used.has(a.name));
  const [options, setOptions] = useState<AltOption[] | null>(null);
  const [recovery, setRecovery] = useState<{ moveTargets: MoveTarget[]; replacements: AltOption[] } | null>(null);
  const isFree = /^free time\b/i.test(current.activity);
  const flexRef = useRef(flex);
  flexRef.current = flex;

  // Saved backups show at once (no request, works on spotty data); the fresh list replaces them when it arrives.
  useEffect(() => {
    if (mode !== "change") return;
    let live = true;
    void flexRef.current.alternatives(slot, []).then((list) => {
      if (live && list) setOptions(list);
    });
    return () => {
      live = false;
    };
  }, [mode, slot]);

  const run = async (fn: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok) {
      setMode("closed");
      setOptions(null);
      setRecovery(null);
    }
  };

  const shown = options ?? stored;

  return (
    <>
      <div className="flex flex-wrap gap-2 sm:col-start-3 sm:justify-end">
        {!current.skipped && (
          <button className={small} aria-expanded={mode === "change"} onClick={() => setMode(mode === "change" ? "closed" : "change")}>
            Change
          </button>
        )}
        {flex.started && !current.skipped && !isFree && (
          <button
            className={small}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await flex.skip(slot);
              setBusy(false);
              if (r) {
                setRecovery(r);
                setMode("missed");
              }
            }}
          >
            I missed this
          </button>
        )}
      </div>
      {mode === "change" && (
        <div className="col-span-full rounded bg-linen p-4" role="region" aria-label={`Change the ${label.toLowerCase()}`}>
          <p className="via-label mb-1">Instead of {current.activity}</p>
          <AltList options={shown} busy={busy} onPick={(name) => void run(() => flex.swap(slot, name, "didnt_want"))} />
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-sand pt-3">
            <button className={small} disabled={busy} onClick={() => void run(() => flex.redo(slot, shown.map((a) => a.name)))}>
              {busy ? "Working…" : "Something else"}
            </button>
            <span className="text-[13px] text-graphite-500">Asks the AI for a different idea (counts as a day redo)</span>
            <button className="ml-auto text-sm text-graphite-500 hover:text-ink" onClick={() => setMode("closed")}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {mode === "missed" && recovery && (
        <div className="col-span-full rounded bg-linen p-4" role="region" aria-label="Missed it">
          <p className="via-label mb-2">Missed {current.activity}</p>
          {recovery.moveTargets.length > 0 && (
            <>
              <p className="text-[15px]">Move it to a later day with free time in {day.city}:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {recovery.moveTargets.slice(0, 4).map((t) => (
                  <button
                    key={`${t.dayNumber}-${t.slot}`}
                    className={small}
                    disabled={busy}
                    onClick={() => void run(() => flex.move(slot, t.dayNumber, t.slot))}
                  >
                    Day {t.dayNumber} {t.slot} · {formatDate(t.date)}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className={`text-[15px] ${recovery.moveTargets.length ? "mt-4" : ""}`}>Or do something nearby now:</p>
          <AltList options={recovery.replacements} busy={busy} onPick={(name) => void run(() => flex.swap(slot, name, "missed"))} />
          <button className="mt-2 text-sm text-graphite-500 hover:text-ink" onClick={() => setMode("closed")}>
            Leave it as missed
          </button>
        </div>
      )}
    </>
  );
}

/** "Re-plan the rest of today": a preview to accept or cancel; nothing changes on its own. */
export function ReplanToday({ flex }: { flex: DayFlex }) {
  const [preview, setPreview] = useState<ReplanPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = preview?.changes.filter((c) => c.kind !== "kept") ?? [];

  return (
    <div className="border-b border-line bg-linen px-6 py-4 md:px-8">
      {!preview ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-graphite-600">Running late or off plan today?</p>
          <button
            className={small}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setPreview(await flex.replanPreview());
              setBusy(false);
            }}
          >
            {busy ? "Working…" : "Re-plan the rest of today"}
          </button>
        </div>
      ) : (
        <div>
          <p className="via-label mb-2">The rest of today</p>
          {changed.length === 0 ? (
            <p className="text-[15px]">Everything still fits. No changes needed.</p>
          ) : (
            <ul className="space-y-1 text-[15px]">
              {changed.map((c) => (
                <li key={c.slot}>
                  <span className="capitalize text-graphite-500">{c.slot}</span>{" "}
                  {c.kind === "moved" ? `${c.after} (moved here)` : c.kind === "dropped" ? `${c.before} dropped, free time instead` : `free time (${c.before} moved)`}
                </li>
              ))}
            </ul>
          )}
          {preview.keptBooked.length > 0 && (
            <p className="mt-2 text-sm text-graphite-600">Kept because they&apos;re booked: {preview.keptBooked.join(", ")}</p>
          )}
          <div className="mt-3 flex gap-2">
            {changed.length > 0 && (
              <button
                className={primary}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const ok = await flex.replanAccept(preview.at);
                  setBusy(false);
                  if (ok) setPreview(null);
                }}
              >
                {busy ? "Saving…" : "Use this plan"}
              </button>
            )}
            <button className={small} onClick={() => setPreview(null)}>
              {changed.length ? "Cancel" : "Close"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
