"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Phase 5.7 instant plans: the planner's version is showing while Claude
 * writes the details. Live updates refresh the page when the text lands; this
 * also checks every 5 seconds in case the live connection dropped.
 */
export function WritingBanner() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <section aria-live="polite" className="border-b border-line bg-linen">
      <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-6 py-3 text-[15px] md:px-10">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald" aria-hidden />
        <span>
          <span className="font-medium">Writing the details…</span>{" "}
          <span className="text-graphite-600">Your route and places are set. Descriptions and tips fill in shortly; editing opens when they do.</span>
        </span>
      </div>
    </section>
  );
}
