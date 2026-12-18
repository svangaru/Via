import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/server/session";
import { loadTripAs } from "@/server/trips";
import { hasRole } from "@via/core/roles";
import { formatDate } from "@via/core/dates";
import { loadActiveItinerary } from "@via/db/persist";
import { dbToTripInput } from "@via/db/trip-mapping";
import { cachedGroundingContext } from "@via/integrations/cache";
import { buildToday } from "@/server/today";
import { LiveRefresh } from "@/components/itinerary/LiveRefresh";
import { TodayActions } from "@/components/today/TodayActions";
import { Logo } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";
export const metadata = { title: "Today · Via" };

const SLOT_LABEL = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" } as const;

/**
 * The Today view (phase 5.7): a confirmed trip, on one of its days (in the
 * day's own zone). Phones open it from the trip page; everything to read comes
 * with the page, so it works on a weak signal. Changes go through the phase
 * 5.5 slot actions and are shown before they're saved.
 */
export default async function TodayPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  if (!userId) redirect(`/auth/signin?callbackUrl=/trip/${params.id}/today`);
  const trip = await loadTripAs(userId, params.id).catch(() => null);
  if (!trip) redirect(`/trip/${params.id}`);
  const full = `/trip/${params.id}?view=full`;
  if (trip.status !== "confirmed") redirect(full);
  const active = await loadActiveItinerary(params.id);
  if (!active) redirect(full);
  const input = dbToTripInput(trip, trip.preferences);
  const { experiences } = await cachedGroundingContext(input.countries, input.startDate, input.endDate);
  const today = buildToday({ days: active.days, timezones: active.timezones, experiences });
  if (!today) redirect(full);
  const canEdit = hasRole(trip.role, "editor");

  return (
    <main className="min-h-screen bg-white pb-16">
      <LiveRefresh tripId={params.id} />
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[720px] items-center justify-between px-5 py-4">
          <Link href="/profile" aria-label="My trips">
            <Logo />
          </Link>
          <Link href={full} className="text-[15px] font-medium underline underline-offset-4">
            Full itinerary
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-[720px] px-5 pt-6">
        <p className="via-label">
          Today · Day {today.dayNumber} · {formatDate(today.date)}
        </p>
        <h1 className="mt-2 text-[34px] font-light leading-[1.05] tracking-tightest">{today.city}</h1>
        {today.theme && <p className="mt-1 text-[16px] text-graphite-600">{today.theme}</p>}
        {today.weather && <p className="mt-3 rounded bg-linen px-3 py-2 text-[15px]">{today.weather}</p>}
      </section>

      <section aria-label="Today's plan" className="mx-auto mt-6 max-w-[720px] px-5">
        <ol className="divide-y divide-line border-y border-line">
          {today.slots.map((s) => (
            <li key={s.slot} className={`py-4 ${s.state === "done" || s.skipped ? "opacity-50" : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="via-label">
                  {SLOT_LABEL[s.slot]}
                  {s.state === "now" && !s.skipped ? " · now" : ""}
                  {s.skipped ? " · missed" : ""}
                </p>
                {s.directions && !s.skipped && s.state !== "done" && (
                  <a href={s.directions} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4">
                    Directions ↗
                  </a>
                )}
              </div>
              <p className={`mt-1 text-[19px] ${s.state === "now" ? "font-medium" : ""}`}>{s.activity}</p>
              {!s.free && (
                <p className="mt-0.5 font-mono text-[12px] tabular-nums text-graphite-500">
                  {s.hours}h · ${Math.round(s.costUsd)}
                </p>
              )}
              {s.tips && s.state !== "done" && <p className="mt-1 text-sm text-graphite-600">{s.tips}</p>}
              {s.backups.length > 0 && s.state !== "done" && (
                <p className="mt-2 text-sm text-graphite-500">Backups: {s.backups.map((b) => b.name).join(" · ")}</p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Coming up" className="mx-auto mt-6 grid max-w-[720px] gap-3 px-5">
        {today.nextStop && (
          <div className="rounded border border-line p-4">
            <p className="via-label">Next stop</p>
            {today.nextStop.kind === "place" ? (
              <p className="mt-1 text-[16px]">
                {SLOT_LABEL[today.nextStop.slot]}: {today.nextStop.name}
                {today.nextStop.directions && (
                  <>
                    {" · "}
                    <a href={today.nextStop.directions} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                      Get there ↗
                    </a>
                  </>
                )}
              </p>
            ) : (
              <p className="mt-1 text-[16px]">
                Tomorrow to {today.nextStop.toCity}: {today.nextStop.mode}
                {today.nextStop.duration ? `, ${today.nextStop.duration}` : ""}
                {today.nextStop.note ? `. ${today.nextStop.note}` : ""}
              </p>
            )}
          </div>
        )}
        {today.nextBooking && (
          <div className="rounded border border-line p-4">
            <p className="via-label">Next booking</p>
            <p className="mt-1 text-[16px]">
              {today.nextBooking.dayNumber === today.dayNumber ? `Today, ${today.nextBooking.slot}` : `Day ${today.nextBooking.dayNumber}, ${today.nextBooking.slot}`}:{" "}
              {today.nextBooking.url ? (
                <a href={today.nextBooking.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  {today.nextBooking.name} ↗
                </a>
              ) : (
                today.nextBooking.name
              )}
            </p>
            {today.nextBooking.notes && <p className="mt-1 text-sm text-graphite-600">{today.nextBooking.notes}</p>}
          </div>
        )}
        {today.stay && (
          <div className="rounded border border-line p-4">
            <p className="via-label">Tonight</p>
            <p className="mt-1 text-[16px]">
              {today.stay.name}
              {today.stay.area ? `, ${today.stay.area}` : ""}
            </p>
          </div>
        )}
      </section>

      <TodayActions
        tripId={params.id}
        dayNumber={today.dayNumber}
        slots={today.slots.map(({ slot, activity, state, skipped, free, outdoor, backups }) => ({ slot, activity, state, skipped, free, outdoor, backups }))}
        food={today.food}
        canEdit={canEdit}
        over={today.over}
      />
    </main>
  );
}
