"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { safeCallbackUrl } from "@/lib/auth-client";
import { Logo } from "@/components/ui/primitives";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

function SignInContent() {
  const searchParams = useSearchParams();
  const callbackUrl = safeCallbackUrl(searchParams.get("callbackUrl"));
  const failed = searchParams.get("error") === "signin_failed";

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="via-fixed via-grid-dark flex flex-col justify-between bg-ink px-6 py-8 text-white md:px-10 lg:py-10">
        <Link href="/" aria-label="Via home" className="w-fit">
          <Logo tone="light" />
        </Link>
        <div className="py-20 lg:py-0">
          <p className="pb-5 font-mono text-[13px] text-graphite-400">sign in</p>
          <h1 className="max-w-[560px] text-[clamp(44px,6vw,80px)] font-light leading-[0.96] tracking-tightest">
            Your trips, saved in one place.
          </h1>
        </div>
        <p className="hidden text-sm text-graphite-400 lg:block">Plan a country, lock the days you love, come back any time.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-16 md:px-10">
        <div className="w-full max-w-[400px]">
          <h2 className="text-[clamp(32px,4vw,44px)] font-normal leading-[1.1] tracking-tighter">Welcome to Via</h2>
          <p className="mb-10 mt-3 text-[17px] text-graphite-500">Sign in with your Google account to continue.</p>

          <GoogleSignInButton callbackUrl={callbackUrl} />

          {failed && (
            <p role="alert" className="mt-6 rounded bg-sand px-4 py-3 text-[15px]">
              Sign-in didn&apos;t complete. Please try again.
            </p>
          )}

          <p className="mt-12 border-t border-line pt-6 text-sm text-graphite-500">
            We only use your name, email and photo to save your trips.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInContent />
    </Suspense>
  );
}
