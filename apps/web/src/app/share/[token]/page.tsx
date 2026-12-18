import type { Metadata } from "next";
import { loadShareCard } from "@/server/share-card";
import { notFound } from "next/navigation";
import { isValidShareToken } from "@/server/sharing";
import { loadSharedItinerary } from "@via/db/persist";
import { dbToTripInput } from "@via/db/trip-mapping";
import { countryFlavor } from "@via/core/constants";
import { bookingIndex } from "@via/core/itinerary/booking";
import { cachedGroundingContext } from "@via/integrations/cache";
import { ItineraryView } from "@/components/itinerary/ItineraryView";
import { Logo, ButtonLink } from "@/components/ui/primitives";
import Link from "next/link";

export const dynamic = "force-dynamic";

/** Title, description and Open Graph tags; the image is ./opengraph-image.tsx. */
export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const card = await loadShareCard(params.token);
  return {
    title: card.metaTitle,
    description: card.metaDescription,
    openGraph: { title: card.metaTitle, description: card.metaDescription, type: "website", siteName: "Via" },
    twitter: { card: "summary_large_image", title: card.metaTitle, description: card.metaDescription },
    robots: { index: false },
  };
}

/** /share/[token] — public, read-only view of a shared itinerary. No auth. */
export default async function SharePage({ params }: { params: { token: string } }) {
  if (!isValidShareToken(params.token)) notFound();

  const shared = await loadSharedItinerary(params.token);
  if (!shared) notFound();

  const t = dbToTripInput(shared.trip, shared.trip.preferences);
  const primaryCode = t.countries[0] ?? "IT";
  const { experiences } = await cachedGroundingContext(t.countries, t.startDate, t.endDate);
  const cityCoords: Record<string, { lat: number; lng: number }> = {};
  for (const e of experiences) {
    if (!(e.city in cityCoords)) cityCoords[e.city] = { lat: e.lat, lng: e.lng };
  }

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-line">
        <header className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-6 py-6 md:px-10">
          <Link href="/" aria-label="Via home">
            <Logo />
          </Link>
          <ButtonLink href="/globe" variant="ink" size="sm" arrow>
            Plan your own
          </ButtonLink>
        </header>
      </div>
      <div className="bg-sand">
        <p className="mx-auto max-w-[1280px] px-6 py-3 text-[15px] md:px-10">
          This itinerary was shared with you. You can view it but not edit it.
        </p>
      </div>
      <ItineraryView
        tripId={shared.trip.id}
        initialDays={shared.days}
        events={[]}
        cityCoords={cityCoords}
        mapboxToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN || null}
        bookings={bookingIndex(experiences)}
        timezones={shared.timezones}
        readOnly
        headline={{
          start: t.startDate,
          end: t.endDate,
          groupSize: t.groupSize,
          countryName: countryFlavor(primaryCode).name,
          countryCode: primaryCode,
        }}
      />
    </main>
  );
}
