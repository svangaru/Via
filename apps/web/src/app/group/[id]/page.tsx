import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUserId, HttpError } from "@/server/session";
import { loadGroupView } from "@/server/group-trip";
import { loadPeople } from "@/server/people";
import { loadVoices } from "@/server/group";
import { loadTripAs } from "@/server/trips";
import { dbToPrefs } from "@via/db/trip-mapping";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { PeoplePanel } from "@/components/itinerary/PeoplePanel";
import { GroupPage } from "@/components/group/GroupPage";
import { DeleteGroupTrip } from "@/components/group/DeleteGroupTrip";
import { AccountLine } from "@/components/auth/AccountLine";
import { prisma } from "@via/db/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Group trip · Via" };

/** A group trip's page (phase 5.6): dates, destination, preferences and flights, plan. */
export default async function GroupTripPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { welcome?: string };
}) {
  const userId = await getCurrentUserId();
  if (!userId) redirect(`/auth/signin?callbackUrl=/group/${params.id}`);

  let view;
  try {
    view = await loadGroupView(userId, params.id);
  } catch (err) {
    // Not on the trip (or it's gone): say so instead of bouncing to the profile.
    if (err instanceof HttpError && err.message === "Trip not found") {
      const me = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
      return <NotOnTrip email={me?.email ?? null} returnTo={`/group/${params.id}`} />;
    }
    redirect("/profile");
  }
  const trip = await loadTripAs(userId, params.id);
  const [people, voices] = await Promise.all([loadPeople(params.id, userId, trip.role), loadVoices(params.id)]);

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <GroupPage
        initial={view}
        sliders={{
          initial: voices.find((v) => v.userId === userId)?.prefs ?? null,
          base: dbToPrefs(trip.preferences),
          voices: voices.length,
        }}
        inviteToken={people.invites?.editor?.token ?? null}
        welcome={searchParams.welcome === "1"}
      />
      <PeoplePanel tripId={params.id} initial={people} linkLife={view.dates ? "24 hours" : "7 days"} />
      <section className="mx-auto max-w-[1280px] border-t border-line px-6 py-10 md:px-10">
        <DeleteGroupTrip tripId={params.id} owner={trip.role === "owner"} redirectTo="/profile" />
      </section>
    </main>
  );
}

function NotOnTrip({ email, returnTo }: { email: string | null; returnTo: string }) {
  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <section className="mx-auto max-w-[640px] px-6 py-20 md:px-10">
        <p className="via-label mb-4">Group trip</p>
        <h1 className="text-[clamp(28px,4vw,44px)] font-light leading-[1.05] tracking-tightest">You&apos;re not on this trip yet</h1>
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
      </section>
    </main>
  );
}
