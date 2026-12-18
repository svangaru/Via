"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";

/** A group trip still being decided, on the profile: open it, or delete it (organizer) / leave it. */
export function GroupTripCard({
  id,
  name,
  detail,
  organizer,
}: {
  id: string;
  name: string;
  detail: string;
  /** null when you're the organizer. */
  organizer: string | null;
}) {
  const router = useRouter();
  const { show, toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const owner = organizer === null;

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(owner ? `/api/trips/${id}` : `/api/trips/${id}/members/me`, { method: "DELETE" });
      if (!res.ok) throw new Error(owner ? "Could not delete the trip" : "Could not leave the trip");
      router.refresh();
    } catch (err) {
      show(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <article className="flex h-full flex-col rounded border border-line p-5 transition-colors hover:border-ink">
      <a href={`/group/${id}`} className="block flex-1">
        <p className="text-[17px] font-medium">{name}</p>
        <p className="mt-1 text-sm text-graphite-600">{detail}</p>
        <p className="mt-3 text-sm text-graphite-500">{owner ? "You're organizing" : `Organized by ${organizer}`}</p>
      </a>
      <div className="mt-4 border-t border-line pt-3">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full text-sm text-graphite-600">
              {owner
                ? "Delete this group trip for everyone? Dates, votes and comments go too. This can't be undone."
                : "Leave this group trip? You can rejoin with a new invite link."}
            </p>
            <Button variant="ink" size="sm" onClick={remove} disabled={busy}>
              {busy ? "Working…" : owner ? "Delete trip" : "Leave trip"}
            </Button>
            <Button variant="text" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="text-sm text-graphite-500 underline-offset-2 hover:text-ink hover:underline"
          >
            {owner ? "Delete" : "Leave"}
          </button>
        )}
      </div>
      {toast}
    </article>
  );
}
