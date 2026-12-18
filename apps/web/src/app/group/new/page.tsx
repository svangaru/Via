import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { GroupSetupForm } from "@/components/group/GroupSetupForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plan a group trip · Via" };

/** The organizer starts a group trip: name, a rough window, a length range, maybe a shortlist. */
export default async function NewGroupPage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/signin?callbackUrl=/group/new");
  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader cta={false} className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>
      <div className="mx-auto max-w-[880px] px-6 py-14 md:px-10 md:py-20">
        <p className="via-label mb-4">Group trip</p>
        <h1 className="text-[clamp(32px,5vw,56px)] font-light leading-[1.02] tracking-tightest">Start with when you&apos;re all free.</h1>
        <p className="mt-5 max-w-[600px] text-[17px] text-graphite-600">
          Give the trip a name and a rough window. Everyone marks the days they can make, Via finds the dates that work, then the group picks
          where to go. You have the final say on every step.
        </p>
        <GroupSetupForm />
      </div>
    </main>
  );
}
