"use client";

import { useState } from "react";
import { SLIDER_GROUPS, type PrefKey, type SliderDef } from "@via/core/constants";
import { PERSONAL_KEYS, type PersonalPrefs } from "@via/core/group";
import { PrefSlider } from "@/components/wizard/PrefSlider";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

const DEFS: SliderDef[] = SLIDER_GROUPS.flatMap((g) => g.sliders).filter((d) => PERSONAL_KEYS.includes(d.key));

/**
 * Each person's own interests and pace on a group trip. Saved per person and
 * blended (60% the group's average, 40% the strongest wish) the next time
 * anyone plans the trip or redoes a day.
 */
export function MySliders({
  tripId,
  initial,
  base,
  voices,
}: {
  tripId: string;
  /** The user's saved sliders, or null when they haven't set any. */
  initial: PersonalPrefs | null;
  /** The trip's sliders, the starting point. */
  base: Record<PrefKey, number>;
  /** How many people have set their own. */
  voices: number;
}) {
  const { show, toast } = useToast();
  const start = () => Object.fromEntries(PERSONAL_KEYS.map((k) => [k, initial?.[k] ?? base[k] ?? 5])) as Record<PrefKey, number>;
  const [values, setValues] = useState(start);
  const [saved, setSaved] = useState(initial !== null);
  const [count, setCount] = useState(voices);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const save = async (clear = false) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/my-sliders`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sliders: clear ? null : values }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Could not save");
      if (clear) {
        setValues(Object.fromEntries(PERSONAL_KEYS.map((k) => [k, base[k] ?? 5])) as Record<PrefKey, number>);
        if (saved) setCount((c) => Math.max(0, c - 1));
      } else if (!saved) {
        setCount((c) => c + 1);
      }
      setSaved(!clear);
      show(clear ? "Your sliders no longer count" : "Saved. They count the next time the trip is planned or a day is redone");
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="border-t border-line bg-linen" aria-labelledby="my-sliders-heading">
      <div className="mx-auto max-w-[1280px] px-6 py-12 md:px-10 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="via-label mb-4">Planning together</p>
            <h2 id="my-sliders-heading" className="text-[32px] font-light leading-tight tracking-tightest">
              Your sliders
            </h2>
            <p className="mt-3 max-w-[640px] text-[15px] text-graphite-600">
              {count === 0
                ? "Set what you want from this trip. Everyone's sliders are blended when the trip is planned, so one person's favourite isn't averaged away."
                : `${count} ${count === 1 ? "person has" : "people have"} set their own. They're blended the next time the trip is planned or a day is redone.`}
            </p>
          </div>
          <Button variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? "Hide" : saved ? "Change your sliders" : "Set your sliders"}
          </Button>
        </div>

        {open && (
          <div className="mt-8">
            <div className="grid gap-x-10 md:grid-cols-2">
              {DEFS.map((def) => (
                <PrefSlider key={def.key} def={def} value={values[def.key]} onChange={(v) => setValues((s) => ({ ...s, [def.key]: v }))} />
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="ink" onClick={() => void save()} disabled={busy}>
                {busy ? "Saving…" : "Save my sliders"}
              </Button>
              {saved && (
                <Button variant="outline" onClick={() => void save(true)} disabled={busy}>
                  Stop using mine
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
      {toast}
    </section>
  );
}
