"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";

export function JoinButton({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/join/${token}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not join");
      router.push(`/trip/${data.tripId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
      setBusy(false);
    }
  };

  return (
    <div>
      <Button variant="primary" arrow onClick={join} disabled={busy}>
        {busy ? "Joining…" : "Join this trip"}
      </Button>
      {error && (
        <p className="mt-4 text-sm text-graphite-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
