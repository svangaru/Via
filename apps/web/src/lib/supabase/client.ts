"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

let browserClient: SupabaseClient | undefined;

/** One Supabase client per browser tab; the session lives in cookies. */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (!browserClient) {
    const { url, publishableKey } = supabaseEnv();
    browserClient = createBrowserClient(url, publishableKey);
  }
  return browserClient;
}
