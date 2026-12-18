"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";

/**
 * Joins on a press, or straight away when the person has just signed in from
 * this page to join (`auto`). Link previews are never signed in, so `auto`
 * can't add anyone by itself.
 */
export function JoinButton({ token, to, auto = false }: { token: string; to: string; auto?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const join = async () => {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/join/${token}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not join");
      router.replace(to);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
      setBusy(false);
      started.current = false;
    }
  };

  useEffect(() => {
    if (auto) void join();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div>
      <Button variant="primary" arrow onClick={() => void join()} disabled={busy} className="w-full">
        {busy ? "Joining…" : "Join this trip"}
      </Button>
      {error && (
        <p className="mt-4 rounded bg-sand px-4 py-3 text-[15px]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
