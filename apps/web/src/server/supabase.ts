import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Supabase client for server components and route handlers, reading the
 * session from the request cookies. Server components can't write cookies;
 * the middleware refreshes the session before they run, so a failed write
 * there is safe to ignore.
 */
export function getSupabaseServerClient(): SupabaseClient {
  const cookieStore = cookies();
  const { url, publishableKey } = supabaseEnv();
  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a server component: cookies are read-only there.
        }
      },
    },
  });
}
