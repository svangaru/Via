"use client";

import { useState } from "react";
import { signOut } from "@/lib/auth-client";

/**
 * "Signed in as … · Use another account". Shown where the wrong Google account
 * is the usual reason something won't open (invite links, group pages).
 */
export function AccountLine({ email, returnTo }: { email: string | null; returnTo: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <p className="text-sm text-graphite-500">
      Signed in{email ? (
        <>
          {" "}as <span className="text-ink">{email}</span>
        </>
      ) : null}
      .{" "}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void signOut({ callbackUrl: returnTo });
        }}
        className="underline underline-offset-4 hover:text-ink disabled:opacity-50"
      >
        {busy ? "Signing out…" : "Use another account"}
      </button>
    </p>
  );
}
