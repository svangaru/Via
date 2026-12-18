"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

const CONFIRM_WORD = "delete";

/**
 * Delete a group trip (organizer) or leave it (everyone else). Deleting removes it for the
 * whole group, so the organizer has to type "delete" before the button unlocks.
 */
export function DeleteGroupTrip({
  tripId,
  owner,
  redirectTo,
  compact = false,
}: {
  tripId: string;
  owner: boolean;
  /** Where to go afterwards; omitted = refresh the current page (the profile). */
  redirectTo?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const unlocked = !owner || typed.trim().toLowerCase() === CONFIRM_WORD;

  const close = () => {
    setOpen(false);
    setTyped("");
  };

  const remove = async () => {
    if (!unlocked) return;
    setBusy(true);
    try {
      const res = await fetch(owner ? `/api/trips/${tripId}` : `/api/trips/${tripId}/members/me`, { method: "DELETE" });
      if (!res.ok) throw new Error(owner ? "Could not delete the trip" : "Could not leave the trip");
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`text-sm underline-offset-2 hover:underline ${compact ? "text-graphite-500" : "text-graphite-600"} hover:text-ink`}
        >
          {owner ? "Delete this group trip" : "Leave this group trip"}
        </button>
        {toast}
      </>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-graphite-600">
        {owner
          ? "This deletes the trip for everyone: dates, votes, flights, comments and any plan. It can't be undone."
          : "Leave this group trip? You can rejoin with a new invite link."}
      </p>
      {owner && (
        <label className="block text-sm text-graphite-600">
          Type <span className="font-mono font-medium text-ink">{CONFIRM_WORD}</span> to confirm
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void remove();
              if (e.key === "Escape") close();
            }}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            aria-label={`Type ${CONFIRM_WORD} to confirm`}
            className="mt-1.5 block w-full max-w-[240px] rounded border border-line px-3 py-2 text-ink focus:border-ink focus:outline-none"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="ink" size="sm" onClick={remove} disabled={busy || !unlocked}>
          {busy ? "Working…" : owner ? "Delete trip" : "Leave trip"}
        </Button>
        <Button variant="text" size="sm" onClick={close} disabled={busy}>
          Cancel
        </Button>
      </div>
      {toast}
    </div>
  );
}
