/**
 * Supabase project URL and publishable key. Both are public by design (they
 * ship to the browser); Row Level Security is what protects the data.
 * Written out in full so Next.js inlines them into client bundles.
 */
export function supabaseEnv(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // ANON_KEY is the older name for the same key; either works.
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see docs/setup.md).",
    );
  }
  return { url, publishableKey };
}
