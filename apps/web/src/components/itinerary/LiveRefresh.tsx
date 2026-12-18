"use client";

import { useRouter } from "next/navigation";
import { useTripLive } from "@/lib/use-trip-live";

/**
 * Re-renders the trip page when someone else on the trip votes, comments,
 * answers a weather swap or makes a new version (Supabase Realtime, phase 5).
 */
export function LiveRefresh({ tripId }: { tripId: string }) {
  const router = useRouter();
  useTripLive(tripId, () => router.refresh());
  return null;
}
