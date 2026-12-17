"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, formatDate, todayIso } from "@via/core/dates";
import type { ProfileTrip } from "@/server/profile";
import { MiniRouteMap } from "@/components/profile/MiniRouteMap";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

type Panel = null | "duplicate" | "delete";

export function TripCard({ trip }: { trip: ProfileTrip }) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [startDate, setStartDate] = useState(() => addDays(todayIso(), 30));

  const href =
    trip.group === "draft" ? `/plan?trip=${trip.id}` : `/trip/${trip.id}`;
  const title = trip.countries.map((c) => c.name).join(" · ");
  const cities = [...new Set(trip.stops.map((s) => s.city))];

  const duplicate = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate }),
      });
      const data = (await res.json()) as { tripId?: string; error?: string };
      if (!res.ok || !data.tripId)
        throw new Error(data.error ?? "Could not duplicate");
      router.push(`/plan?trip=${data.tripId}`);
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not duplicate");
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete the trip");
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not delete the trip");
      setBusy(false);
    }
  };

  return (
    <article className="flex flex-col overflow-hidden rounded border border-line bg-white">
      <Link href={href} className="block" aria-label={`Open ${title}`}>
        <MiniRouteMap stops={trip.stops} className="w-full" />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="text-lg font-medium text-ink">
            <Link href={href} className="hover:underline">
              {title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-graphite-500">
            {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
            {trip.days > 0 && ` · ${trip.days} days`}
          </p>
          {cities.length > 0 && (
            <p className="mt-2 line-clamp-2 text-sm text-ink">
              {cities.join(" → ")}
            </p>
          )}
          {trip.group === "draft" && (
            <p className="mt-2 text-sm text-graphite-500">Not generated yet</p>
          )}
        </div>

        {panel === null && (
          <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-2 text-sm">
            <Link
              href={href}
              className="font-medium text-ink underline-offset-4 hover:underline"
            >
              {trip.group === "draft" ? "Continue planning" : "Open trip"}
            </Link>
            <button
              className="text-graphite-500 hover:text-ink"
              onClick={() => setPanel("duplicate")}
            >
              Duplicate
            </button>
            <button
              className="text-graphite-500 hover:text-ink"
              onClick={() => setPanel("delete")}
            >
              Delete
            </button>
          </div>
        )}

        {panel === "duplicate" && (
          <div className="mt-auto space-y-3 border-t border-line pt-4">
            <label
              htmlFor={`dup-${trip.id}`}
              className="block text-sm text-ink"
            >
              New start date (same length, countries and sliders)
            </label>
            <input
              id={`dup-${trip.id}`}
              type="date"
              className="via-field"
              min={todayIso()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <div className="flex gap-3">
              <Button
                size="sm"
                variant="ink"
                onClick={duplicate}
                disabled={busy || !startDate}
              >
                {busy ? "Copying…" : "Duplicate"}
              </Button>
              <Button
                size="sm"
                variant="text"
                onClick={() => setPanel(null)}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {panel === "delete" && (
          <div
            className="mt-auto space-y-3 border-t border-line pt-4"
            role="alertdialog"
            aria-label="Delete trip"
          >
            <p className="text-sm text-ink">
              Delete this trip and every version of its itinerary? This
              can&apos;t be undone.
            </p>
            <div className="flex gap-3">
              <Button size="sm" variant="ink" onClick={remove} disabled={busy}>
                {busy ? "Deleting…" : "Delete trip"}
              </Button>
              <Button
                size="sm"
                variant="text"
                onClick={() => setPanel(null)}
                disabled={busy}
              >
                Keep it
              </Button>
            </div>
          </div>
        )}
      </div>
      {toast}
    </article>
  );
}
