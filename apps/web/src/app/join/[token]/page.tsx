import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { deletedTripForInvite, inviteInfo } from "@/server/people";
import { tripRole } from "@/server/trips";
import { formatDate } from "@via/core/dates";
import { ButtonLink, Logo } from "@/components/ui/primitives";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { AccountLine } from "@/components/auth/AccountLine";
import { prisma } from "@via/db/client";
import { loadInvitePreview, previewMetadata } from "@/server/share-card";
import { JoinButton } from "./JoinButton";

export const dynamic = "force-dynamic";

/** Link-preview tags: the country's photo, trip or group name, dates and the organizer's first name. */
export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  return previewMetadata(await loadInvitePreview(params.token));
}

/** "a, b and c" */
const listJoin = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * An invite link's landing page: the trip on the left, Google sign-in (or the
 * Join button) on the right. It joins only when the button is pressed, so link
 * previews in chat apps never add anyone.
 */
export default async function JoinPage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams: { joining?: string };
}) {
  const info = await inviteInfo(params.token);
  const userId = await getCurrentUserId();
  const tripPage = (tripId: string) => (info?.group ? `/group/${tripId}` : `/trip/${tripId}`);

  if (info && userId && (await tripRole(userId, info.tripId))) redirect(tripPage(info.tripId));

  const live = info && info.status !== "expired" ? info : null;
  // Phase 5.7: a link to a trip that was deleted says so. Only former members
  // learn the name, who deleted it and when.
  const deleted = info ? null : await deletedTripForInvite(params.token, userId);
  const email = userId
    ? ((await prisma.user.findUnique({ where: { id: userId }, select: { email: true } }))?.email ?? null)
    : null;
  const here = `/join/${params.token}`;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="via-fixed via-grid-dark flex flex-col justify-between bg-ink px-6 py-8 text-white md:px-10 lg:py-10">
        <Link href="/" aria-label="Via home" className="w-fit">
          <Logo tone="light" />
        </Link>
        <div className="py-20 lg:py-0">
          <p className="pb-5 font-mono text-[13px] text-graphite-400">invite</p>
          <h1 className="max-w-[560px] text-[clamp(44px,6vw,80px)] font-light leading-[0.96] tracking-tightest">
            {live ? "You've been invited to a trip!" : info ? "This link has expired." : deleted ? "This trip was deleted." : "This link no longer works."}
          </h1>
          {live && (
            <>
              <p className="mt-8 max-w-[520px] text-[19px] text-graphite-200">
                {live.group
                  ? `${live.ownerName} is planning ${live.group.name}.`
                  : `${live.ownerName}'s trip to ${listJoin(live.countries)}, ${formatDate(live.startDate)} → ${formatDate(live.endDate)}.`}
              </p>
              {live.group && (
                <p className="mt-3 max-w-[520px] text-[17px] text-graphite-400">
                  {live.group.datesPicked
                    ? `${formatDate(live.startDate)} → ${formatDate(live.endDate)}${live.countries.length ? ` in ${listJoin(live.countries)}` : ""}. Join to vote and add your flights.`
                    : "Mark the days you're free. Via finds the dates that work for everyone, then the group picks where to go."}
                </p>
              )}
            </>
          )}
        </div>
        <p className="hidden text-sm text-graphite-400 lg:block">Plan together, vote on the route, keep everyone&apos;s flights in one place.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-16 md:px-10">
        <div className="w-full max-w-[400px]">
          {deleted ? (
            <>
              <h2 className="text-[clamp(28px,3.5vw,40px)] font-normal leading-[1.1] tracking-tighter">This trip was deleted</h2>
              {deleted.wasMember && (
                <p className="mt-3 text-[17px] text-graphite-500">
                  {deleted.deletedBy} deleted {deleted.tripName} on {formatDate(deleted.deletedAt.slice(0, 10))}.
                </p>
              )}
              <div className="mt-10 flex flex-wrap gap-3">
                <ButtonLink href="/plan" variant="ink">
                  Plan a new trip
                </ButtonLink>
                {deleted.wasMember && (
                  <>
                    <ButtonLink href="/group/new" variant="outline">
                      Start a group trip
                    </ButtonLink>
                    <ButtonLink href="/profile" variant="text">
                      Go to my trips
                    </ButtonLink>
                  </>
                )}
              </div>
            </>
          ) : !live ? (
            <>
              <h2 className="text-[clamp(28px,3.5vw,40px)] font-normal leading-[1.1] tracking-tighter">Ask for a new link</h2>
              <p className="mb-10 mt-3 text-[17px] text-graphite-500">
                {info
                  ? `Invite links last ${info.linkLife}. Ask ${info.ownerName} for a new one.`
                  : "The trip's owner reset it or turned it off. Ask them for a new one."}
              </p>
              <ButtonLink href="/" variant="outline">
                Go to Via
              </ButtonLink>
              {userId && (
                <div className="mt-8">
                  <AccountLine email={email} returnTo={here} />
                </div>
              )}
            </>
          ) : (
            <>
              <h2 className="text-[clamp(28px,3.5vw,40px)] font-normal leading-[1.1] tracking-tighter">
                {userId ? "Join the trip" : "Sign in to join"}
              </h2>
              <p className="mb-10 mt-3 text-[17px] text-graphite-500">
                You&apos;ll join as{" "}
                {live.role === "editor"
                  ? "an editor: you can add your dates, vote, change preferences and pick routes."
                  : "a viewer: you can see the plan and export it."}
              </p>
              {userId ? (
                <>
                  <JoinButton
                    token={params.token}
                    to={live.group ? `/group/${live.tripId}?welcome=1` : `/trip/${live.tripId}`}
                    auto={searchParams.joining === "1"}
                  />
                  <div className="mt-6">
                    <AccountLine email={email} returnTo={here} />
                  </div>
                </>
              ) : (
                <>
                  <GoogleSignInButton callbackUrl={`${here}?joining=1`} />
                  <p className="mt-6 text-sm text-graphite-500">Signing in joins you to the trip straight away.</p>
                </>
              )}
              <p className="mt-12 border-t border-line pt-6 text-sm text-graphite-500">
                We only use your name, email and photo to save your trips.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
