import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/server/supabase";

/** Only same-site paths, so the callback can't be used to redirect elsewhere. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/globe";
}

/**
 * Google sends the user back to Supabase, and Supabase sends them here with a
 * one-time `code`. Exchanging it sets the session cookies.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const { error } = await getSupabaseServerClient().auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    console.warn(`[auth] code exchange failed: ${error.message}`);
  }

  const back = new URL("/auth/signin", origin);
  back.searchParams.set("callbackUrl", next);
  back.searchParams.set("error", "signin_failed");
  return NextResponse.redirect(back);
}
