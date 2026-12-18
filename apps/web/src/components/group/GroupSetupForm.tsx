"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { GLOBE_COUNTRIES } from "@via/core/constants";
import { addDays, todayIso } from "@via/core/dates";
import { MAX_GROUP_TRIP_DAYS, setupProblem } from "@via/core/group-trip";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

const LIVE = GLOBE_COUNTRIES.filter((c) => c.active);

export function GroupSetupForm() {
  const router = useRouter();
  const { show, toast } = useToast();
  const [today, setToday] = useState(() => todayIso());
  const [name, setName] = useState("");
  const [windowStart, setWindowStart] = useState(() => addDays(todayIso(), 30));
  const [windowEnd, setWindowEnd] = useState(() => addDays(todayIso(), 120));
  const [minDays, setMinDays] = useState(5);
  const [maxDays, setMaxDays] = useState(7);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => setToday(todayIso()), []);

  const problem = !name.trim() ? "Give the trip a name" : setupProblem({ windowStart, windowEnd, minDays, maxDays }, today);

  const toggle = (code: string) => setShortlist((s) => (s.includes(code) ? s.filter((c) => c !== code) : [...s, code]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), windowStart, windowEnd, minDays, maxDays, shortlist }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start the trip");
      router.push(`/group/${data.tripId}`);
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not start the trip");
      setBusy(false);
    }
  };

  const days = Array.from({ length: MAX_GROUP_TRIP_DAYS - 1 }, (_, i) => i + 2);

  return (
    <form onSubmit={submit} className="mt-12 space-y-10">
      <label className="block">
        <span className="via-label mb-2 block">Trip name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Summer with the uni crew" className="via-field w-full" />
      </label>

      <fieldset>
        <legend className="via-label mb-2">Rough date window</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm text-graphite-500">Earliest start</span>
            <input type="date" min={today} value={windowStart} onChange={(e) => setWindowStart(e.target.value)} className="via-field w-full" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-graphite-500">Latest end</span>
            <input type="date" min={windowStart} value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} className="via-field w-full" />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="via-label mb-2">Trip length</legend>
        <div className="flex flex-wrap items-center gap-3 text-[15px]">
          <select value={minDays} onChange={(e) => setMinDays(Number(e.target.value))} aria-label="Shortest trip in days" className="via-field w-24">
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <span>to</span>
          <select value={maxDays} onChange={(e) => setMaxDays(Number(e.target.value))} aria-label="Longest trip in days" className="via-field w-24">
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <span>days</span>
        </div>
      </fieldset>

      <fieldset>
        <legend className="via-label mb-2">Countries to choose from (optional)</legend>
        <p className="mb-4 text-sm text-graphite-500">Leave them all off to let the group vote on every live country. Pick one and there&apos;s no vote.</p>
        <div className="flex flex-wrap gap-2">
          {LIVE.map((c) => {
            const on = shortlist.includes(c.code);
            return (
              <button
                type="button"
                key={c.code}
                onClick={() => toggle(c.code)}
                aria-pressed={on}
                className={`h-10 rounded border px-3 text-[15px] transition-colors ${on ? "border-ink bg-ink text-white" : "border-graphite-200 hover:border-ink"}`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-8">
        <Button type="submit" variant="primary" arrow disabled={!!problem || busy}>
          {busy ? "Starting…" : "Start the group trip"}
        </Button>
        {problem && <span className="text-sm text-graphite-500">{problem}</span>}
      </div>
      {toast}
    </form>
  );
}
