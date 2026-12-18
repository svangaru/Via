import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { loadGroupView } from "@/server/group-trip";
import { loadPeople } from "@/server/people";
import { loadVoices } from "@/server/group";
import { loadTripAs } from "@/server/trips";
import { dbToPrefs } from "@via/db/trip-mapping";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { PeoplePanel } from "@/components/itinerary/PeoplePanel";
import { GroupPage } from "@/components/group/GroupPage";
import { DeleteGroupTrip } from "@/components/group/DeleteGroupTrip";

export const dynamic = "force-dynamic";
export const metadata = { title: "Group trip · Via" };

/** A group trip's page (phase 5.6): dates, destination, preferences and flights, plan. */
export default async function GroupTripPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  if (!userId) redirect(`/auth/signin?callbackUrl=/group/${params.id}`);

  const view = await loadGroupView(userId, params.id).catch(() => null);
  if (!view) redirect("/profile");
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
      />
      <PeoplePanel tripId={params.id} initial={people} linkLife={view.dates ? "24 hours" : "7 days"} />
      <section className="mx-auto max-w-[1280px] border-t border-line px-6 py-10 md:px-10">
        <DeleteGroupTrip tripId={params.id} owner={trip.role === "owner"} redirectTo="/profile" />
      </section>
    </main>
  );
}
