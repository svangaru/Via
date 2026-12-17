"use client";

import { useEffect, useState } from "react";

/** Minimal transient toast. Returns a `show(message)` callback and the element. */
export function useToast() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 2600);
    return () => clearTimeout(t);
  }, [msg]);

  const toast = msg ? (
    <div
      role="status"
      className="via-fixed fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded border border-graphite-600 bg-ink px-4 py-3 text-[15px] text-white"
    >
      {msg}
    </div>
  ) : null;

  return { show: setMsg, toast };
}
