"use client";

import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Live updates for a trip (phase 5, Dec 18, 2026). Joins the trip's private
 * Realtime channel ("trip:<id>"), which the database broadcasts to on every
 * vote, comment, availability change, feed entry and new itinerary version
 * (migration 20261226120000_phase5_realtime). Messages say only which table
 * changed; `onChange` should refetch through the app's API, which checks
 * access as usual. Only the trip's members can join (RLS on realtime.messages).
 *
 * Bursts (one save can touch several rows) are folded into one call. A refused
 * or dropped join is retried a few times with backoff.
 */
export function useTripLive(tripId: string | null, onChange: (tables: string[]) => void, enabled = true): void {
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    if (!tripId || !enabled) return;
    const supabase = getSupabaseBrowserClient();
    let channel: RealtimeChannel | null = null;
    let stopped = false;
    let attempts = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let flush: ReturnType<typeof setTimeout> | undefined;
    const pending = new Set<string>();

    const join = async () => {
      if (stopped) return;
      await supabase.realtime.setAuth(); // the signed-in user's token, from the session cookie
      if (stopped) return;
      channel = supabase
        .channel(`trip:${tripId}`, { config: { private: true } })
        .on("broadcast", { event: "change" }, ({ payload }) => {
          const table = typeof payload?.table === "string" ? payload.table : "unknown";
          pending.add(table);
          clearTimeout(flush);
          flush = setTimeout(() => {
            const tables = [...pending];
            pending.clear();
            latest.current(tables);
          }, 500);
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") attempts = 0;
          if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !stopped && attempts < 5) {
            attempts++;
            const ch = channel;
            channel = null;
            if (ch) void supabase.removeChannel(ch);
            retry = setTimeout(join, 1000 * 2 ** attempts);
          }
        });
    };
    void join();

    return () => {
      stopped = true;
      clearTimeout(retry);
      clearTimeout(flush);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [tripId, enabled]);
}
