"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { SlotAlternate } from "@via/core/itinerary/schema";
import { useToast } from "@/components/ui/Toast";

type SlotName = "morning" | "afternoon" | "evening";
type Mode = "late" | "rain" | "food" | "missed" | "else";

interface Slot {
  slot: SlotName;
  activity: string;
  state: "done" | "now" | "later";
  skipped: boolean;
  free: boolean;
  outdoor: boolean;
  backups: SlotAlternate[];
}
interface Alt {
  name: string;
  description?: string;
  hours: number;
  cost_usd: number;
  distanceKm?: number | null;
}
interface Food {
  name: string;
  description: string;
  cost_usd: number;
  distanceKm: number;
  directions: string;
}
interface ReplanPreview {
  changes: { slot: SlotName; before: string; after: string; kind: "kept" | "moved" | "dropped" | "freed" }[];
  dropped: string[];
}
interface MoveTarget {
  dayNumber: number;
  date: string;
  slot: SlotName;
}

const LABEL: Record<SlotName, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };
const big = "flex h-16 items-center justify-center rounded border border-ink px-3 text-[17px] font-medium text-ink active:bg-sand disabled:opacity-40";
const primary = "h-11 rounded bg-ink px-4 text-[15px] font-medium text-white disabled:opacity-40";
const quiet = "h-11 rounded border border-graphite-200 px-4 text-[15px] text-ink disabled:opacity-40";

/**
 * The Today view's buttons (phase 5.7). Running late, Raining and I missed
 * this use the phase 5.5 slot actions and the planner, with no Claude call;
 * Need food nearby comes with the page. "Something else" offers the planner's
 * places first and asks Haiku only when none fit. Every change is shown first
 * and saved (as a new version) only when accepted.
 */
export function TodayActions({
  tripId,
  dayNumber,
  slots,
  food,
  canEdit,
  over,
}: {
  tripId: string;
  dayNumber: number;
  slots: Slot[];
  food: Food[];
  canEdit: boolean;
  over: boolean;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async <T,>(payload: Record<string, unknown>): Promise<T | null> => {
    try {
      const res = await fetch(`/api/trips/${tripId}/slot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayNumber, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      return data as T;
    } catch (err) {
      show(err instanceof TypeError ? "No connection. Your plan is still here; try again when you have signal" : err instanceof Error ? err.message : "Something went wrong");
      return null;
    }
  };
  const done = () => {
    setMode(null);
    router.refresh();
  };
  const run = async (fn: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok) done();
  };

  const open = (m: Mode) => setMode(mode === m ? null : m);
  const ahead = slots.filter((s) => s.state !== "done" && !s.skipped && !s.free);
  const missable = slots.filter((s) => s.state !== "later" && !s.skipped && !s.free);

  return (
    <section aria-label="Change today" className="mx-auto mt-8 max-w-[720px] px-5">
      <p className="via-label mb-3">Plans changed?</p>
      {canEdit ? (
        <div className="grid grid-cols-2 gap-3">
          <button className={big} disabled={over} onClick={() => open("late")}>Running late</button>
          <button className={big} disabled={over} onClick={() => open("rain")}>Raining</button>
          <button className={big} onClick={() => open("food")}>Need food nearby</button>
          <button className={big} onClick={() => open("missed")}>I missed this</button>
          <button className={`${big} col-span-2`} disabled={!ahead.length} onClick={() => open("else")}>Something else</button>
        </div>
      ) : (
        <>
          <button className={`${big} w-full`} onClick={() => open("food")}>Need food nearby</button>
          <p className="mt-3 text-sm text-graphite-500">An editor can change today&apos;s plan.</p>
        </>
      )}

      <div className="mt-5" aria-live="polite">
        {mode === "late" && <Late call={call} run={run} busy={busy} onCancel={() => setMode(null)} />}
        {mode === "rain" && <Rain slots={ahead.filter((s) => s.outdoor)} call={call} run={run} busy={busy} onCancel={() => setMode(null)} />}
        {mode === "food" && (
          <Panel title="Food nearby" onCancel={() => setMode(null)} cancelLabel="Close">
            {food.length === 0 ? (
              <p className="text-[15px] text-graphite-600">Nothing in Via&apos;s list close by.</p>
            ) : (
              <ul className="divide-y divide-sand">
                {food.map((f) => (
                  <li key={f.name} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-[16px] font-medium">{f.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-graphite-600">{f.description}</p>
                      <p className="mt-1 font-mono text-[12px] tabular-nums text-graphite-500">{f.distanceKm} km · ~${Math.round(f.cost_usd)}</p>
                    </div>
                    <a href={f.directions} target="_blank" rel="noopener noreferrer" className={`${quiet} inline-flex shrink-0 items-center`}>
                      Go ↗
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
        {mode === "missed" && <Missed slots={missable} call={call} run={run} busy={busy} onCancel={() => setMode(null)} />}
        {mode === "else" && <SomethingElse slots={ahead} call={call} run={run} busy={busy} onCancel={() => setMode(null)} />}
      </div>
      {toast}
    </section>
  );
}

type Call = <T>(payload: Record<string, unknown>) => Promise<T | null>;
type Run = (fn: () => Promise<boolean>) => Promise<void>;

function Panel({ title, children, onCancel, cancelLabel = "Cancel" }: { title: string; children: React.ReactNode; onCancel: () => void; cancelLabel?: string }) {
  return (
    <div className="rounded border border-line p-4">
      <p className="mb-3 text-[17px] font-medium">{title}</p>
      {children}
      <button className="mt-4 text-sm text-graphite-600 underline underline-offset-4" onClick={onCancel}>
        {cancelLabel}
      </button>
    </div>
  );
}

function AltList({ options, busy, onPick }: { options: Alt[]; busy: boolean; onPick: (name: string) => void }) {
  return (
    <ul className="divide-y divide-sand">
      {options.map((a) => (
        <li key={a.name} className="flex items-start justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="text-[16px] font-medium">{a.name}</p>
            {a.description && <p className="mt-0.5 line-clamp-2 text-sm text-graphite-600">{a.description}</p>}
            <p className="mt-1 font-mono text-[12px] tabular-nums text-graphite-500">
              ${Math.round(a.cost_usd)} · {a.hours}h{a.distanceKm != null ? ` · ${a.distanceKm} km away` : ""}
            </p>
          </div>
          <button className={`${primary} shrink-0`} disabled={busy} onClick={() => onPick(a.name)}>
            Use this
          </button>
        </li>
      ))}
    </ul>
  );
}

function Late({ call, run, busy, onCancel }: { call: Call; run: Run; busy: boolean; onCancel: () => void }) {
  const [preview, setPreview] = useState<{ at: string; plan: ReplanPreview } | null | "none">(null);
  useEffect(() => {
    const at = new Date().toISOString();
    void call<{ preview: ReplanPreview; at: string }>({ action: "replan", at }).then((r) => setPreview(r ? { at: r.at, plan: r.preview } : "none"));
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const changes = preview && preview !== "none" ? preview.plan.changes.filter((c) => c.kind !== "kept") : [];
  return (
    <Panel title="Running late: the rest of today, re-planned" onCancel={onCancel}>
      {preview === null && <p className="text-[15px] text-graphite-600">Working it out…</p>}
      {preview === "none" && <p className="text-[15px] text-graphite-600">Couldn&apos;t re-plan right now.</p>}
      {preview && preview !== "none" && (
        <>
          {changes.length === 0 ? (
            <p className="text-[15px]">You still have time for everything. Nothing needs to change.</p>
          ) : (
            <ul className="space-y-1.5 text-[15px]">
              {changes.map((c) => (
                <li key={`${c.slot}-${c.before}`}>
                  <span className="text-graphite-500">{LABEL[c.slot]}:</span>{" "}
                  {c.kind === "dropped" ? `drop ${c.before}` : c.kind === "freed" ? `${c.before} → free time` : `${c.before} → ${c.after}`}
                </li>
              ))}
            </ul>
          )}
          {changes.length > 0 && (
            <button
              className={`${primary} mt-4`}
              disabled={busy}
              onClick={() => void run(async () => !!(await call({ action: "replan", at: preview.at, accept: true })))}
            >
              Accept
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

function Rain({ slots, call, run, busy, onCancel }: { slots: Slot[]; call: Call; run: Run; busy: boolean; onCancel: () => void }) {
  const [options, setOptions] = useState<Record<string, Alt[] | null>>({});
  useEffect(() => {
    for (const s of slots) {
      void call<{ alternatives: Alt[] }>({ action: "alternatives", slot: s.slot, exclude: [], indoorOnly: true }).then((r) =>
        setOptions((o) => ({ ...o, [s.slot]: r?.alternatives ?? [] })),
      );
    }
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Panel title="Raining: indoor places instead" onCancel={onCancel}>
      {slots.length === 0 ? (
        <p className="text-[15px]">Nothing left today is outdoors. You&apos;re set.</p>
      ) : (
        slots.map((s) => (
          <div key={s.slot} className="mb-4">
            <p className="text-[15px] text-graphite-600">
              {LABEL[s.slot]}: instead of <span className="text-ink">{s.activity}</span>
            </p>
            {options[s.slot] === undefined ? (
              <p className="mt-1 text-sm text-graphite-500">Looking…</p>
            ) : options[s.slot]?.length ? (
              <AltList
                options={options[s.slot]!}
                busy={busy}
                onPick={(to) => void run(async () => !!(await call({ action: "swap", slot: s.slot, to, reason: "weather" })))}
              />
            ) : (
              <p className="mt-1 text-sm text-graphite-500">No indoor place nearby suits this slot.</p>
            )}
          </div>
        ))
      )}
    </Panel>
  );
}

function Missed({ slots, call, run, busy, onCancel }: { slots: Slot[]; call: Call; run: Run; busy: boolean; onCancel: () => void }) {
  const [pick, setPick] = useState<Slot | null>(slots.length === 1 ? slots[0] : null);
  const [recovery, setRecovery] = useState<{ slot: SlotName; moveTargets: MoveTarget[]; replacements: Alt[] } | null>(null);
  const router = useRouter();

  if (recovery) {
    return (
      <Panel title="Marked as missed. Fit it in later?" onCancel={() => { onCancel(); router.refresh(); }} cancelLabel="Leave it">
        {recovery.moveTargets.length > 0 && (
          <ul className="mb-3 space-y-2">
            {recovery.moveTargets.slice(0, 4).map((t) => (
              <li key={`${t.dayNumber}-${t.slot}`}>
                <button
                  className={quiet}
                  disabled={busy}
                  onClick={() => void run(async () => !!(await call({ action: "move", slot: recovery.slot, toDay: t.dayNumber, toSlot: t.slot })))}
                >
                  Move to day {t.dayNumber}, {t.slot}
                </button>
              </li>
            ))}
          </ul>
        )}
        {recovery.replacements.length > 0 && (
          <>
            <p className="text-[15px] text-graphite-600">Or fill the slot now:</p>
            <AltList
              options={recovery.replacements}
              busy={busy}
              onPick={(to) => void run(async () => !!(await call({ action: "swap", slot: recovery.slot, to, reason: "missed" })))}
            />
          </>
        )}
      </Panel>
    );
  }
  return (
    <Panel title="I missed this" onCancel={onCancel}>
      {slots.length === 0 ? (
        <p className="text-[15px]">Nothing so far today to mark as missed.</p>
      ) : !pick ? (
        <div className="flex flex-wrap gap-2">
          {slots.map((s) => (
            <button key={s.slot} className={quiet} onClick={() => setPick(s)}>
              {LABEL[s.slot]}: {s.activity}
            </button>
          ))}
        </div>
      ) : (
        <>
          <p className="text-[16px]">Mark {pick.activity} as missed?</p>
          <button
            className={`${primary} mt-3`}
            disabled={busy}
            onClick={async () => {
              const r = await call<{ moveTargets: MoveTarget[]; replacements: Alt[] }>({ action: "skip", slot: pick.slot });
              if (r) setRecovery({ slot: pick.slot, ...r });
            }}
          >
            Yes, I missed it
          </button>
        </>
      )}
    </Panel>
  );
}

function SomethingElse({ slots, call, run, busy, onCancel }: { slots: Slot[]; call: Call; run: Run; busy: boolean; onCancel: () => void }) {
  const [slot, setSlot] = useState<Slot>(slots.find((s) => s.state === "now") ?? slots[0]);
  const [options, setOptions] = useState<Alt[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [proposal, setProposal] = useState<{ proposalId: string; before: string; after: { activity: string; tips: string; cost_usd: number; duration_hours: number } } | null>(null);
  const [thinking, setThinking] = useState(false);

  useEffect(() => {
    setOptions(null);
    setProposal(null);
    setAsking(false);
    void call<{ alternatives: Alt[] }>({ action: "alternatives", slot: slot.slot, exclude: [] }).then((r) => setOptions(r?.alternatives ?? null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot.slot]);

  // Saved backups show at once (no signal needed); the fresh list replaces them.
  const shown: Alt[] = options ?? slot.backups;
  return (
    <Panel title="Something else" onCancel={onCancel}>
      {slots.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {slots.map((s) => (
            <button key={s.slot} className={s.slot === slot.slot ? primary : quiet} onClick={() => setSlot(s)}>
              {LABEL[s.slot]}
            </button>
          ))}
        </div>
      )}
      <p className="text-[15px] text-graphite-600">
        Instead of <span className="text-ink">{slot.activity}</span>:
      </p>
      {proposal ? (
        <div className="mt-3 rounded bg-linen p-3">
          <p className="text-[16px] font-medium">{proposal.after.activity}</p>
          {proposal.after.tips && <p className="mt-1 text-sm text-graphite-600">{proposal.after.tips}</p>}
          <p className="mt-1 font-mono text-[12px] tabular-nums text-graphite-500">
            ${Math.round(proposal.after.cost_usd)} · {proposal.after.duration_hours}h
          </p>
          <div className="mt-3 flex gap-2">
            <button
              className={primary}
              disabled={busy}
              onClick={() => void run(async () => !!(await call({ action: "redo_accept", proposalId: proposal.proposalId })))}
            >
              Accept
            </button>
            <button className={quiet} onClick={() => setProposal(null)}>
              No thanks
            </button>
          </div>
        </div>
      ) : (
        <>
          {shown.length > 0 && (
            <AltList options={shown} busy={busy} onPick={(to) => void run(async () => !!(await call({ action: "swap", slot: slot.slot, to })))} />
          )}
          {!asking ? (
            <button className={`${quiet} mt-3`} onClick={() => setAsking(true)}>
              None of these
            </button>
          ) : (
            <div className="mt-3">
              <label className="block text-[15px] text-graphite-600">
                What would you like instead? (optional)
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={200}
                  placeholder="Somewhere quiet with a view"
                  className="mt-1.5 block w-full rounded border border-line px-3 py-2 text-ink focus:border-ink focus:outline-none"
                />
              </label>
              <button
                className={`${primary} mt-3`}
                disabled={thinking}
                onClick={async () => {
                  setThinking(true);
                  const r = await call<{ proposal: { proposalId: string; before: string; after: { activity: string; tips: string; cost_usd: number; duration_hours: number } } }>({
                    action: "redo",
                    slot: slot.slot,
                    turnedDown: shown.map((a) => a.name),
                    note: note.trim() || undefined,
                    preview: true,
                  });
                  setThinking(false);
                  if (r) setProposal(r.proposal);
                }}
              >
                {thinking ? "Thinking…" : "Suggest something"}
              </button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
