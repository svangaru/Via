"use client";

import type { GenerationEngine } from "@via/core/types";
import { Logo } from "@/components/ui/primitives";

/** Full-screen generation progress, shown while the itinerary streams in. */
export function GeneratingScreen({
  progress,
  phase,
  engine,
  countryName,
}: {
  progress: number;
  phase: string;
  engine: GenerationEngine;
  countryName: string;
}) {
  const pct = Math.round(progress * 100);
  return (
    <div className="via-grid flex min-h-screen flex-col bg-linen">
      <div className="mx-auto w-full max-w-[1280px] px-6 py-6 md:px-10">
        <Logo />
      </div>
      <div className="flex flex-1 items-center">
        <div className="mx-auto w-full max-w-[1280px] px-6 md:px-10">
          <p className="via-label mb-6">Building your trip</p>
          <h1 className="text-[clamp(44px,7vw,96px)] font-light leading-[0.96] tracking-tightest">
            {countryName}, your way.
          </h1>
          <div className="mt-12 max-w-[640px]">
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <p className="text-[17px] text-graphite-600" aria-live="polite">
                {phase}
              </p>
              <span className="font-mono text-sm tabular-nums">{pct}%</span>
            </div>
            <div
              className="h-[2px] w-full bg-graphite-200"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label="Generation progress"
            >
              <div
                className="h-full bg-emerald transition-[width] duration-500 ease-via"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-4 font-mono text-[12px] text-graphite-500">
              engine: {engine === "live" ? "claude (live)" : "mock fallback"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
