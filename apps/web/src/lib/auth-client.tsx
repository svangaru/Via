"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Browser-side login state, shaped like the old NextAuth `useSession` so
 * components stay simple. For display only: the server checks the session
 * itself on every request.
 */
export type SessionStatus = "loading" | "authenticated" | "unauthenticated";

export interface SessionUser {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
}

interface SessionState {
  status: SessionStatus;
  data: { user: SessionUser } | null;
}

const SessionContext = createContext<SessionState>({ status: "loading", data: null });

function toSessionUser(user: User): SessionUser {
  const meta = user.user_metadata ?? {};
  return {
    id: user.id,
    email: user.email ?? null,
    name: (meta.full_name as string | undefined) ?? (meta.name as string | undefined) ?? null,
    image: (meta.avatar_url as string | undefined) ?? null,
  };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading", data: null });

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    // Fires once with the current session (INITIAL_SESSION), then on every change.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(
        session?.user
          ? { status: "authenticated", data: { user: toSessionUser(session.user) } }
          : { status: "unauthenticated", data: null },
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

/** Keeps post-login redirects on this site: only plain paths like "/globe". */
export function safeCallbackUrl(value: string | null | undefined, fallback = "/globe"): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : fallback;
}

/** Sends the user to the sign-in page; they come back to `callbackUrl` afterwards. */
export async function signIn(options: { callbackUrl?: string } = {}): Promise<void> {
  const next = safeCallbackUrl(options.callbackUrl);
  window.location.assign(`/auth/signin?callbackUrl=${encodeURIComponent(next)}`);
}

/**
 * Redirect-based Google sign-in through Supabase. Google's consent screen shows
 * the Supabase project domain here, so it is only the fallback for when
 * Google's own button can't load (for example on an origin Google doesn't allow).
 */
export async function signInWithGoogleRedirect(options: { callbackUrl?: string } = {}): Promise<void> {
  const next = safeCallbackUrl(options.callbackUrl);
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });
  if (error) throw error;
}

/**
 * Finishes Google Identity Services sign-in: hands Google's ID token and the
 * raw nonce (Google saw its SHA-256 hash) to Supabase, which sets the session.
 */
export async function signInWithGoogleIdToken(token: string, rawNonce: string): Promise<void> {
  const { error } = await getSupabaseBrowserClient().auth.signInWithIdToken({
    provider: "google",
    token,
    nonce: rawNonce,
  });
  if (error) throw error;
}

export async function signOut(options: { callbackUrl?: string } = {}): Promise<void> {
  await getSupabaseBrowserClient().auth.signOut();
  // Full reload so server components drop any signed-in state.
  window.location.assign(options.callbackUrl ?? "/");
}
