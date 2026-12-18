import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { inviteInfo } from "@/server/people";
import { tripRole } from "@/server/trips";
import { formatDate } from "@via/core/dates";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { ButtonLink } from "@/components/ui/primitives";
import { JoinButton } from "./JoinButton";

export const dynamic = "force-dynamic";

/** "a, b and c" */
const listJoin = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * An invite link's landing page. It shows the trip and joins only when the
 * button is pressed, so link previews in chat apps never add anyone.
 */
export default async function JoinPage({ params }: { params: { token: string } }) {
  const info = await inviteInfo(params.token);
  const userId = await getCurrentUserId();

  if (info && userId && (await tripRole(userId, info.tripId))) redirect(`/trip/${info.tripId}`);

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <div className="mx-auto max-w-[720px] px-6 py-16 md:px-10 md:py-24">
        {!info || info.status === "expired" ? (
          <>
            <p className="via-label mb-4">Invite</p>
            <h1 className="text-[clamp(32px,5vw,56px)] font-light leading-[1.02] tracking-tightest">
              {info ? "This link has expired." : "This link no longer works."}
            </h1>
            <p className="mt-6 text-[17px] text-graphite-600">
              {info
                ? `Invite links last ${info.linkLife}. Ask ${info.ownerName} for a new one.`
                : "The trip's owner reset it or turned it off. Ask them for a new one."}
            </p>
            <div className="mt-10">
              <ButtonLink href="/" variant="outline">
                Go to Via
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p className="via-label mb-4">You&apos;re invited</p>
            <h1 className="text-[clamp(32px,5vw,56px)] font-light leading-[1.02] tracking-tightest">
              {info.group ? `${info.ownerName} is planning ${info.group.name}.` : `${info.ownerName}'s trip to ${listJoin(info.countries)}.`}
            </h1>
            {info.group && (
              <p className="mt-6 text-[17px] text-graphite-600">
                {info.group.datesPicked
                  ? `${formatDate(info.startDate)} → ${formatDate(info.endDate)}${info.countries.length ? ` in ${listJoin(info.countries)}` : ""}. Join to vote and add your flights.`
                  : "Join to mark the days you're free. Via finds the dates that work for everyone, then the group picks where to go."}
              </p>
            )}
            <p className={`${info.group ? "mt-3" : "mt-6"} text-[17px] text-graphite-600`}>
              {info.group ? null : `${formatDate(info.startDate)} → ${formatDate(info.endDate)}. `}You&apos;ll join as{" "}
              {info.role === "editor"
                ? "an editor: you can change preferences, pick routes, redo days and accept swaps."
                : "a viewer: you can see the plan and export it."}
            </p>
            <div className="mt-10">
              {userId ? (
                <JoinButton token={params.token} />
              ) : (
                <ButtonLink href={`/auth/signin?callbackUrl=/join/${params.token}`} variant="primary" arrow>
                  Sign in to join
                </ButtonLink>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
