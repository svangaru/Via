import { redirect } from "next/navigation";
import { getCurrentUserId, HttpError } from "@/server/session";
import { loadGroupView } from "@/server/group-trip";
import { loadPeople } from "@/server/people";
import { loadVoices } from "@/server/group";
import { loadTripAs, tripAccess } from "@/server/trips";
import { AccessMessage } from "@/components/trip/AccessMessages";
import { dbToPrefs } from "@via/db/trip-mapping";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { PeoplePanel } from "@/components/itinerary/PeoplePanel";
import { GroupPage } from "@/components/group/GroupPage";
import { DeleteGroupTrip } from "@/components/group/DeleteGroupTrip";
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
    // Not on the trip: former members are told what happened (phase 5.7);
    // anyone else gets the same page whether the trip exists or not.
    if (err instanceof HttpError && err.message === "Trip not found") {
      const [access, me] = await Promise.all([
        tripAccess(userId, params.id),
        prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      ]);
      if (access.kind !== "member") return <AccessMessage access={access} email={me?.email ?? null} returnTo={`/group/${params.id}`} />;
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
