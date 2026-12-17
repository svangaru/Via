"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ItineraryVersion } from "@via/db/persist";
import { useToast } from "@/components/ui/Toast";

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Earlier versions of a trip's itinerary (each regenerate makes one). The
 * profile shows only the current version; older ones are reachable here.
 */
export function VersionBar({
  tripId,
  versions,
  viewingId,
  canEdit = true,
}: {
  tripId: string;
  versions: ItineraryVersion[];
  viewingId: string;
  /** Viewers can look at older versions but not make one current. */
  canEdit?: boolean;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [busy, setBusy] = useState(false);
  const viewing = versions.find((v) => v.id === viewingId);
  const viewingOld = viewing && !viewing.isActive;

  const makeCurrent = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/versions/${viewingId}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Could not switch versions");
      router.push(`/trip/${tripId}`);
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not switch versions");
      setBusy(false);
    }
  };

  return (
    <div className="border-b border-line bg-linen">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3 text-sm md:px-10">
        {viewingOld ? (
          <>
            <span className="text-ink">
              Viewing an older version from {when(viewing.createdAt)} (read
              only).
            </span>
            {canEdit && (
              <button
                onClick={makeCurrent}
                disabled={busy}
                className="font-medium text-ink underline underline-offset-4 disabled:opacity-40"
              >
                {busy ? "Switching…" : "Make this the current version"}
              </button>
            )}
            <Link
              href={`/trip/${tripId}`}
              className="text-graphite-500 hover:text-ink"
            >
              Back to current
            </Link>
          </>
        ) : (
          <label className="flex items-center gap-3">
            <span className="text-graphite-500">Versions</span>
            <select
              className="rounded border border-graphite-200 bg-white px-2 py-1 text-ink"
              value={viewingId}
              onChange={(e) =>
                router.push(
                  e.target.value === versions[0]?.id && versions[0]?.isActive
                    ? `/trip/${tripId}`
                    : `/trip/${tripId}?version=${e.target.value}`,
                )
              }
            >
              {versions.map((v, i) => (
                <option key={v.id} value={v.id}>
                  {v.isActive ? "Current" : `Version ${versions.length - i}`} · {when(v.createdAt)}
                  {v.note ? ` · ${v.note.length > 60 ? `${v.note.slice(0, 59)}…` : v.note}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {toast}
    </div>
  );
}
