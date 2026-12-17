"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * Full-screen transition played when the user commits to a destination:
 * thin sand rings expand over an ink fade before we route to the planner.
 */
export function LaunchTransition({ destinationLabel }: { destinationLabel: string }) {
  const reduce = useReducedMotion();
  const ease = [0.33, 1, 0.68, 1] as const;

  return (
    <motion.div
      className="via-fixed fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-ink"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease }}
    >
      {!reduce &&
        [0, 0.15, 0.3].map((delay, i) => (
          <motion.span
            key={i}
            className="absolute rounded-full border border-sand"
            initial={{ width: 24, height: 24, opacity: 0.8 }}
            animate={{ width: 1600, height: 1600, opacity: 0 }}
            transition={{ duration: 1.1, delay, ease }}
          />
        ))}

      <motion.div
        className="relative z-10 flex flex-col items-center gap-4 text-center"
        initial={reduce ? false : { y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease }}
      >
        <p className="font-mono text-[13px] text-graphite-400">plotting your route</p>
        <p className="text-[clamp(40px,6vw,72px)] font-light leading-none tracking-tightest text-white">
          {destinationLabel}
        </p>
      </motion.div>
    </motion.div>
  );
}
