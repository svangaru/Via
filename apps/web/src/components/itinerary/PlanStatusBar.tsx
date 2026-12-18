"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/**
 * "Use this plan" and "This is the plan" (phase 5.7). Everyone on the trip
 * sees who confirmed it and when; the server decides who may confirm or undo.
 */
export function PlanStatusBar({
  tripId,
  confirmed,
  by,
  at,
  canConfirm,
  canUndo,
  writing = false,
  isGroup = false,
}: {
  tripId: string;
  confirmed: boolean;
  by: string | null;
  at: string | null;
  canConfirm: boolean;
  canUndo: boolean;
  /** Claude is still writing this version: confirming waits. */
  writing?: boolean;
  isGroup?: boolean;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [busy, setBusy] = useState(false);

  const call = async (method: "POST" | "DELETE") => {
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/plan`, { method });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  if (!confirmed && !canConfirm) return null;

  return (
    <section aria-label="Plan status" className={`border-b border-line ${confirmed ? "bg-ink text-white" : "bg-white"}`}>
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-2 px-6 py-3 text-[15px] md:px-10">
        {confirmed ? (
          <>
            <span className="font-medium">This is the plan</span>
            <span className="text-graphite-300">
              {by ? `Confirmed by ${by}` : "Confirmed"}
              {at ? ` on ${day(at)}` : ""}
            </span>
            {canUndo && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Undo? The trip goes back to planning, and forecast updates and reminders stop.")) void call("DELETE");
                }}
                className="text-sm text-graphite-300 underline-offset-4 hover:text-white hover:underline disabled:opacity-40"
              >
                Undo
              </button>
            )}
          </>
        ) : (
          <>
            <span className="text-graphite-600">
              {isGroup ? "Happy with this route? Confirm it for the whole group." : "Happy with this plan?"} Confirming turns on the Today view, forecast updates and booking reminders.
            </span>
            <Button variant="ink" size="sm" disabled={busy || writing} onClick={() => void call("POST")}>
              {writing ? "Writing the details…" : busy ? "Confirming…" : "Use this plan"}
            </Button>
          </>
        )}
      </div>
      {toast}
    </section>
  );
}
