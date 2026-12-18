"use client";

import Link from "next/link";
import { useSession, signOut } from "@/lib/auth-client";
import { Logo, ButtonLink } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * Top bar used across the app. `tone="light"` is for dark backgrounds
 * (landing hero, globe); the default is for white and linen pages.
 */
export function SiteHeader({
  tone = "dark",
  cta = true,
  className = "",
}: {
  tone?: "dark" | "light";
  cta?: boolean;
  className?: string;
}) {
  const { status, data } = useSession();
  const authed = status === "authenticated";
  const muted = tone === "light" ? "text-graphite-200 hover:text-white" : "text-graphite-500 hover:text-ink";

  return (
    <header className={`flex items-center justify-between gap-6 ${className}`}>
      <Link href="/" aria-label="Via home">
        <Logo tone={tone} />
      </Link>
      <nav className="flex flex-wrap items-center justify-end gap-x-8 gap-y-2 text-[15px]">
        {authed && (
          <Link href="/globe" className={`hidden transition-colors duration-200 sm:inline ${muted}`}>
            Globe
          </Link>
        )}
        {authed && (
          <Link href="/group/new" className={`hidden transition-colors duration-200 sm:inline ${muted}`}>
            Group trip
          </Link>
        )}
        {authed && (
          <Link
            href="/profile"
            className={`inline-flex items-center gap-2 transition-colors duration-200 ${muted}`}
          >
            {data?.user?.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.user.image} alt="" width={24} height={24} className="h-6 w-6 rounded-full" referrerPolicy="no-referrer" />
            )}
            My trips
          </Link>
        )}
        {authed ? (
          <button
            onClick={() => void signOut({ callbackUrl: "/" })}
            className={`transition-colors duration-200 ${muted}`}
            title={data?.user?.email ?? undefined}
          >
            Sign out
          </button>
        ) : (
          status !== "loading" && (
            <Link href="/auth/signin?callbackUrl=/globe" className={`transition-colors duration-200 ${muted}`}>
              Log in
            </Link>
          )
        )}
        <ThemeToggle className={muted} />
        {cta && (
          <ButtonLink href="/globe" variant={tone === "light" ? "light" : "ink"} size="sm" arrow>
            Plan a trip
          </ButtonLink>
        )}
      </nav>
    </header>
  );
}
