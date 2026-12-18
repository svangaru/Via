import Link from "next/link";
import { formatDate } from "@via/core/dates";
import type { TripAccess } from "@via/core/trip-access";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { AccountLine } from "@/components/auth/AccountLine";
import { ButtonLink } from "@/components/ui/primitives";

/**
 * What a trip or group link shows someone who can't open it (phase 5.7).
 * Outsiders always get NotOnTrip, whatever the trip's state, so a link never
 * reveals whether a trip exists or existed.
 */
export function AccessMessage({ access, email, returnTo }: { access: Exclude<TripAccess, { kind: "member" }>; email: string | null; returnTo: string }) {
  switch (access.kind) {
    case "deleted":
      return (
        <Shell label="Trip deleted" title="This trip was deleted">
          <p className="mt-4 text-[17px] text-graphite-600">
            {access.deletedBy} deleted <span className="text-ink">{access.tripName}</span> on {when(access.deletedAt)}.
          </p>
          <NextSteps />
        </Shell>
      );
    case "removed":
      return (
        <Shell label="Trip" title="You're no longer on this trip">
          <p className="mt-4 text-[17px] text-graphite-600">The trip&apos;s owner removed you, so its plan and group pages don&apos;t open for you any more.</p>
          <NextSteps />
        </Shell>
      );
    case "left":
      return (
        <Shell label="Trip" title="You left this trip">
          <p className="mt-4 text-[17px] text-graphite-600">
            To rejoin, you&apos;ll need a new invite link (it has /join/ in it) from someone on the trip.
          </p>
          <NextSteps />
        </Shell>
      );
    case "outsider":
      return <NotOnTrip email={email} returnTo={returnTo} />;
  }
}

/** The UTC date it was deleted ("Fri, Dec 18"). */
const when = (iso: string) => formatDate(iso.slice(0, 10));

function NextSteps() {
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <ButtonLink href="/plan" variant="ink">
        Plan a new trip
      </ButtonLink>
      <ButtonLink href="/group/new" variant="outline">
        Start a group trip
      </ButtonLink>
      <ButtonLink href="/profile" variant="text">
        Go to my trips
      </ButtonLink>
    </div>
  );
}

function Shell({ label, title, children }: { label: string; title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <section className="mx-auto max-w-[640px] px-6 py-20 md:px-10">
        <p className="via-label mb-4">{label}</p>
        <h1 className="text-[clamp(28px,4vw,44px)] font-light leading-[1.05] tracking-tightest">{title}</h1>
        {children}
      </section>
    </main>
  );
}

/** The same page for anyone not on the trip, whether it exists or not. */
export function NotOnTrip({ email, returnTo }: { email: string | null; returnTo: string }) {
  return (
    <Shell label="Trip" title="You're not on this trip yet">
      <p className="mt-4 text-[17px] text-graphite-600">
        This page only opens for people on the trip. Ask the organizer to send you the invite link (it has /join/ in
        it). Opening that link lets you join in one step.
      </p>
      <div className="mt-8 rounded border border-line p-5">
        <AccountLine email={email} returnTo={returnTo} />
        <p className="mt-2 text-sm text-graphite-500">Already joined from another account? Switch to it and this page opens.</p>
      </div>
      <Link href="/profile" className="mt-8 inline-block text-[15px] underline underline-offset-4">
        Go to my trips
      </Link>
    </Shell>
  );
}
