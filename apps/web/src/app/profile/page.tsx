import { redirect } from "next/navigation";
import { prisma } from "@via/db/client";
import { getCurrentUserId } from "@/server/session";
import { loadProfileTrips, type ProfileTrip } from "@/server/profile";
import { TripCard } from "@/components/profile/TripCard";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { ButtonLink } from "@/components/ui/primitives";
import { STAGE_LABEL, isGroupStage } from "@via/core/group-trip";
import { formatDate } from "@via/core/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your trips · Via" };

const SECTIONS: { key: ProfileTrip["group"]; title: string; blurb: string }[] =
  [
    {
      key: "upcoming",
      title: "Upcoming",
      blurb: "Trips still to come or under way.",
    },
    {
      key: "draft",
      title: "Drafts",
      blurb: "Planned in the wizard but not generated yet.",
    },
    { key: "past", title: "Past", blurb: "Trips whose last day has passed." },
  ];

export default async function ProfilePage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/signin?callbackUrl=/profile");

  const [user, trips] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, image: true, email: true },
    }),
    loadProfileTrips(userId),
  ]);
  const name = user?.name || user?.email?.split("@")[0] || "Traveler";
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Group trips still being decided get their own section (phase 5.6).
  const gathering = trips
    .filter((t) => t.groupTrip && t.group === "draft")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Upcoming soonest first; past most recent first; drafts newest first.
  const grouped = {
    upcoming: trips.filter((t) => t.group === "upcoming"),
    past: trips.filter((t) => t.group === "past").reverse(),
    draft: trips
      .filter((t) => t.group === "draft" && !t.groupTrip)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <SiteHeader className="mx-auto max-w-[1280px] px-6 py-6 md:px-10" />
      </div>

      <div className="mx-auto max-w-[1280px] px-6 py-12 md:px-10 lg:py-16">
        <header className="flex items-center gap-5">
          {user?.image ? (
            // Google profile photo; a plain img avoids configuring remote image hosts.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.image}
              alt=""
              width={64}
              height={64}
              className="h-16 w-16 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span
              className="flex h-16 w-16 items-center justify-center rounded-full bg-sand text-xl text-ink"
              aria-hidden
            >
              {initials}
            </span>
          )}
          <div>
            <h1 className="text-[clamp(28px,3.5vw,40px)] font-normal leading-tight tracking-tighter text-ink">
              {name}
            </h1>
            <p className="text-sm text-graphite-500">
              {trips.length} {trips.length === 1 ? "trip" : "trips"}
            </p>
          </div>
          <div className="ml-auto hidden gap-3 sm:flex">
            <ButtonLink href="/group/new" variant="outline" size="sm">
              Group trip
            </ButtonLink>
            <ButtonLink href="/globe" variant="ink" size="sm" arrow>
              Plan a trip
            </ButtonLink>
          </div>
        </header>

        {gathering.length > 0 && (
          <section className="mt-14" aria-labelledby="h-groups">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
              <h2 id="h-groups" className="text-2xl font-normal text-ink">
                Group trips <span className="text-graphite-500">{gathering.length}</span>
              </h2>
              <p className="text-sm text-graphite-500">Still picking dates, a destination or a route together.</p>
            </div>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {gathering.map((t) => (
                <li key={t.id}>
                  <a href={`/group/${t.id}`} className="block rounded border border-line p-5 transition-colors hover:border-ink">
                    <p className="text-[17px] font-medium">{t.groupTrip!.name}</p>
                    <p className="mt-1 text-sm text-graphite-600">
                      {isGroupStage(t.groupTrip!.stage) ? STAGE_LABEL[t.groupTrip!.stage] : "Planning"} step
                      {t.groupTrip!.datesPicked ? ` · ${formatDate(t.startDate)} → ${formatDate(t.endDate)}` : ""}
                      {t.countries.length ? ` · ${t.countries.map((c) => c.name).join(", ")}` : ""}
                    </p>
                    <p className="mt-3 text-sm text-graphite-500">{t.ownerName ? `Organized by ${t.ownerName}` : "You're organizing"}</p>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {trips.length === 0 ? (
          <section className="mt-16 rounded border border-line bg-linen px-8 py-16 text-center">
            <h2 className="text-2xl font-normal text-ink">No trips yet</h2>
            <p className="mx-auto mt-2 max-w-md text-graphite-500">
              Pick countries on the globe, set what you care about, and your
              plan lands here.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/globe" variant="ink" arrow>
                Plan a trip
              </ButtonLink>
              <ButtonLink href="/group/new" variant="outline">
                Plan a group trip
              </ButtonLink>
            </div>
          </section>
        ) : (
          SECTIONS.filter((s) => grouped[s.key].length > 0).map((s) => (
            <section
              key={s.key}
              className="mt-14"
              aria-labelledby={`h-${s.key}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
                <h2 id={`h-${s.key}`} className="text-2xl font-normal text-ink">
                  {s.title}{" "}
                  <span className="text-graphite-500">
                    {grouped[s.key].length}
                  </span>
                </h2>
                <p className="text-sm text-graphite-500">{s.blurb}</p>
              </div>
              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {grouped[s.key].map((t) => (
                  <TripCard key={t.id} trip={t} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </main>
  );
}
