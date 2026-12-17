"use client";

import type { PlanCard } from "@via/ml/options";
import { MiniRouteMap } from "@/components/profile/MiniRouteMap";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { Button } from "@/components/ui/primitives";
import { countryImage } from "@via/core/country-images";

export interface ShownOption {
  id: string;
  card: PlanCard;
  /** One line on what sets this route apart from the others. */
  summary?: string | null;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const hours = (h: number) => (h < 1 ? "under an hour" : `about ${Math.round(h)} h`);

/**
 * Three plans side by side: route, nights per city, highlights, travel and
 * cost. Plain facts only (no "Relaxed" or "Adventurous" labels), in the order
 * the server shuffled them.
 */
export function PlanChooser({
  countryName,
  options,
  busy,
  onPick,
  onNoneOfThese,
  onBack,
}: {
  countryName: string;
  options: ShownOption[];
  /** A request is running: the new set or the pick. */
  busy: boolean;
  onPick: (optionId: string) => void;
  onNoneOfThese: () => void;
  onBack: () => void;
}) {
  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <main className="mx-auto max-w-[1280px] px-6 py-12 md:px-10 lg:py-16">
        <p className="via-label mb-4">Pick a route</p>
        <h1 className="text-[clamp(32px,4.5vw,56px)] font-light leading-[1.02] tracking-tightest">
          {options.length === 1 ? `One route for ${countryName}.` : `${plural(options.length, "way")} to see ${countryName}.`}
        </h1>
        <p className="mt-4 max-w-[640px] text-[17px] text-graphite-600">
          Same dates and preferences, different routes. Pick the one that looks right and we&apos;ll write it day by day.
        </p>

        <div className={`mt-10 grid gap-6 ${options.length >= 3 ? "lg:grid-cols-3" : options.length === 2 ? "md:grid-cols-2" : ""}`}>
          {options.map(({ id, card, summary }, i) => (
            <article key={id} className="flex flex-col border border-line" aria-label={`Route ${i + 1}`}>
              <MiniRouteMap
                stops={card.stops}
                photo={countryImage(card.stops[0]?.countryCode ?? "", i)}
                sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
                className="w-full"
              />
              <div className="flex flex-1 flex-col p-6">
                <p className="text-[15px] font-medium leading-snug">
                  {card.stops
                    .map((s) => s.city)
                    .filter((c, j, all) => j === 0 || all[j - 1] !== c)
                    .join(" → ")}
                </p>
                {summary && <p className="mt-2 text-[15px] leading-snug text-graphite-600">{summary}</p>}

                <ol className="mt-5 border-t border-line">
                  {card.stops.map((s, j) => (
                    <li key={`${s.city}-${j}`} className="border-b border-line py-3">
                      <div className="flex items-baseline justify-between gap-4 text-[15px]">
                        <span>{s.city}</span>
                        <span className="font-mono text-[13px] tabular-nums text-graphite-600">
                          {s.nights > 0 ? plural(s.nights, "night") : "fly home"}
                        </span>
                      </div>
                      {s.highlights.length > 0 && (
                        <p className="mt-1 text-sm text-graphite-500">{s.highlights.join(" · ")}</p>
                      )}
                    </li>
                  ))}
                </ol>

                <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <Fact k="Travel between cities" v={card.moves === 0 ? "none" : hours(card.travelHours)} />
                  <Fact k="Moves" v={card.moves === 0 ? "one base" : String(card.moves)} />
                  <Fact k="Planned places" v={String(card.places)} />
                  <Fact k="Est. per person" v={`$${card.estCostUsd.toLocaleString()}`} />
                </dl>

                <div className="mt-auto pt-6">
                  <Button variant="primary" arrow className="w-full justify-center" disabled={busy} onClick={() => onPick(id)}>
                    Choose this route
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-8">
          <Button variant="outline" onClick={onBack} disabled={busy}>
            Back to edit
          </Button>
          <Button variant="ink" onClick={onNoneOfThese} disabled={busy}>
            {busy ? "Finding routes…" : "None of these, show others"}
          </Button>
        </div>
      </main>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-graphite-500">{k}</dt>
      <dd className="mt-0.5 font-mono tabular-nums">{v}</dd>
    </div>
  );
}
