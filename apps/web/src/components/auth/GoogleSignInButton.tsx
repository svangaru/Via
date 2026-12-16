"use client";

import { useEffect, useRef, useState } from "react";
import {
  signInWithGoogleIdToken,
  signInWithGoogleRedirect,
} from "@/lib/auth-client";

/**
 * "Sign in with Google" drawn by Google Identity Services. Because the token is
 * issued to this site directly, Google's consent screen names this domain
 * instead of the Supabase project. Falls back to the redirect flow when no
 * client ID is configured or Google's script fails to load.
 */

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        nonce: string;
        use_fedcm_for_prompt?: boolean;
        ux_mode?: "popup" | "redirect";
        context?: "signin" | "signup" | "use";
      }): void;
      renderButton(
        parent: HTMLElement,
        options: {
          type?: "standard" | "icon";
          theme?: "outline" | "filled_blue" | "filled_black";
          size?: "large" | "medium" | "small";
          text?: "signin_with" | "signup_with" | "continue_with" | "signin";
          shape?: "rectangular" | "pill" | "circle" | "square";
          logo_alignment?: "left" | "center";
          width?: number;
        },
      ): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";

function loadGsiScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Google sign-in failed to load")), { once: true });
    if (!existing) {
      script.src = GSI_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

/** Random nonce for Supabase, plus its SHA-256 hex digest for Google. */
async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { raw, hashed };
}

export function GoogleSignInButton({ callbackUrl }: { callbackUrl: string }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const slotRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "fallback" | "signing-in">(
    clientId ? "loading" : "fallback",
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    (async () => {
      try {
        const [{ raw, hashed }] = await Promise.all([makeNonce(), loadGsiScript()]);
        if (cancelled || !slotRef.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          nonce: hashed,
          context: "signin",
          ux_mode: "popup",
          use_fedcm_for_prompt: true,
          callback: async ({ credential }) => {
            setState("signing-in");
            setError("");
            try {
              await signInWithGoogleIdToken(credential, raw);
              // Full navigation so server components see the new session cookie.
              window.location.assign(callbackUrl);
            } catch {
              setState("ready");
              setError("Sign-in didn't complete. Please try again.");
            }
          },
        });
        const width = Math.min(400, Math.max(240, slotRef.current.clientWidth));
        window.google.accounts.id.renderButton(slotRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          width,
        });
        setState("ready");
      } catch {
        if (!cancelled) setState("fallback");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clientId, callbackUrl]);

  const redirect = () => void signInWithGoogleRedirect({ callbackUrl });

  return (
    <div className="flex w-full flex-col gap-4">
      {state !== "fallback" && (
        <div className="relative min-h-[44px] w-full">
          <div ref={slotRef} className="w-full" aria-busy={state !== "ready"} />
          {state === "loading" && <div className="absolute inset-0 animate-pulse rounded bg-linen" />}
        </div>
      )}

      {state === "fallback" && (
        <button
          onClick={redirect}
          className="inline-flex h-12 w-full items-center justify-center gap-3 rounded border border-graphite-200 bg-white text-base font-medium text-ink transition-colors duration-200 hover:border-ink"
        >
          Continue with Google
        </button>
      )}

      {state === "signing-in" && <p className="text-[15px] text-graphite-500">Signing you in…</p>}
      {error && (
        <p role="alert" className="text-[15px] text-ink">
          {error}
        </p>
      )}

      {state !== "fallback" && (
        <button
          onClick={redirect}
          className="self-start text-sm text-graphite-500 underline underline-offset-4 transition-colors hover:text-ink"
        >
          Button not showing? Sign in another way
        </button>
      )}
    </div>
  );
}
