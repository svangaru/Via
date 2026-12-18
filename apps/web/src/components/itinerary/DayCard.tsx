"use client";

import { formatDate } from "@via/core/dates";
import type { ItineraryDay } from "@via/core/itinerary/schema";
import type { DayBooking } from "@via/core/itinerary/booking";
import type { SwapSuggestion } from "@via/core/weather-swap";
import { DayComments, VoteButtons, type DayTalk } from "@/components/itinerary/DayTalk";
import { ReplanToday, SlotControls, type DayFlex, type SlotName } from "@/components/itinerary/SlotFlex";

function Slot({
  label,
  name,
  day,
  talk,
  flex,
}: {
  label: string;
  name: SlotName;
  day: ItineraryDay;
  talk?: DayTalk | null;
  flex?: DayFlex | null;
}) {
  const slot = day[name];
  const votable = talk?.votable.has(slot.activity);
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-line px-6 py-5 sm:grid-cols-[120px_1fr_auto] sm:gap-x-6 sm:gap-y-3 md:px-8">
      <span className="via-label pt-0.5">{label}</span>
      <div className="min-w-0">
        <p className={`text-[17px] font-medium leading-snug ${slot.skipped ? "text-graphite-500 line-through" : ""}`}>{slot.activity}</p>
        {slot.skipped && (
          <span className="mt-1 inline-flex items-center rounded bg-sand px-2 py-0.5 text-[12px] text-ink">Missed</span>
        )}
        {slot.tips && <p className="mt-1 text-[15px] leading-[1.45] text-graphite-500">{slot.tips}</p>}
      </div>
      <div className="flex flex-col gap-2 sm:items-end">
        <span className="font-mono text-[13px] tabular-nums text-graphite-600 sm:text-right">
          ${Math.round(slot.cost_usd)} · {slot.duration_hours}h
        </span>
        {talk && votable && <VoteButtons name={slot.activity} tally={talk.votes[slot.activity]} onVote={talk.onVote} />}
      </div>
      {flex && <SlotControls day={day} slot={name} label={label} flex={flex} />}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`flex h-11 w-11 items-center justify-center rounded border transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-30 ${
        pressed ? "border-emerald bg-emerald text-white" : "border-graphite-200 text-ink hover:border-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function DayCard({
  day,
  locked,
  onLock,
  onRegen,
  regenLoading,
  readOnly = false,
  bookings = [],
  zoneLabel = null,
  swap = null,
  onSwap,
  onDismissSwap,
  swapLoading = false,
  talk = null,
  flex = null,
}: {
  day: ItineraryDay;
  locked: boolean;
  onLock: () => void;
  onRegen: () => void;
  regenLoading: boolean;
  readOnly?: boolean;
  bookings?: DayBooking[];
  /** Shown when this day's zone differs from the trip's. */
  zoneLabel?: string | null;
  /** A weather swap on offer for this day. */
  swap?: SwapSuggestion | null;
  onSwap?: () => void;
  onDismissSwap?: () => void;
  swapLoading?: boolean;
  /** The group's votes, comments and who the day suits (current version only). */
  talk?: DayTalk | null;
  /** Slot changes (phase 5.5); null for viewers, old versions and share pages. */
  flex?: DayFlex | null;
}) {
  return (
    <article
      className={`overflow-hidden rounded border bg-white transition-colors duration-200 ${locked ? "border-emerald" : "border-line"}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-6 py-6 md:px-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span className="font-mono text-[13px] text-graphite-500">
              Day {String(day.day_number).padStart(2, "0")}
            </span>
            <h2 className="text-[30px] font-normal leading-tight tracking-tight">{day.city}</h2>
            <span className="text-[15px] text-graphite-500">{formatDate(day.date)}</span>
            {zoneLabel && <span className="font-mono text-[12px] text-graphite-500">{zoneLabel}</span>}
          </div>
          {day.day_theme && <p className="mt-2 text-[15px] text-graphite-600">{day.day_theme}</p>}
          {talk?.leaning && (
            <p className="mt-2 inline-flex items-center rounded bg-linen px-2.5 py-1 text-[13px] text-ink">
              {talk.leaning.name}&apos;s {talk.leaning.theme} day
            </p>
          )}
        </div>
        {!readOnly && (
          <div className="flex shrink-0 gap-2">
            <IconButton label={locked ? "Unlock day" : "Lock day"} onClick={onLock} pressed={locked}>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="7" width="10" height="7" rx="1" />
                <path d={locked ? "M5 7V5a3 3 0 016 0v2" : "M5 7V5a3 3 0 015.8-1"} />
              </svg>
            </IconButton>
            <IconButton label="Regenerate this day" onClick={onRegen} disabled={locked || regenLoading}>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className={`h-4 w-4 ${regenLoading ? "animate-spin" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M13.25 8A5.25 5.25 0 1 1 11.7 4.3" />
                <path d="M12.25 1.75v2.75H9.5" />
              </svg>
            </IconButton>
          </div>
        )}
      </header>

      {(day.transport_from_previous || day.event_highlight) && (
        <div className="flex flex-wrap gap-2 border-b border-line px-6 py-4 md:px-8">
          {day.transport_from_previous && (
            <span className="inline-flex items-center rounded bg-sand px-2.5 py-1 text-[13px]">
              {day.transport_from_previous.mode} · {day.transport_from_previous.duration} · $
              {Math.round(day.transport_from_previous.cost_usd)}
            </span>
          )}
          {day.event_highlight && (
            <span className="inline-flex items-center rounded bg-emerald px-2.5 py-1 text-[13px] text-white">
              Live event · {day.event_highlight.name}
            </span>
          )}
        </div>
      )}
      {day.transport_from_previous?.booking_note && (
        <p className="border-b border-line px-6 py-3 text-sm text-graphite-500 md:px-8">
          {day.transport_from_previous.booking_note}
        </p>
      )}

      {bookings.length > 0 && (
        <ul className="border-b border-line bg-linen">
          {bookings.map((b) => (
            <li
              key={b.name}
              className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-sand px-6 py-3 last:border-0 md:px-8"
            >
              <span className="inline-flex items-center rounded bg-emerald px-2 py-0.5 font-mono text-[12px] text-white">
                Book by {formatDate(b.bookBy)}
              </span>
              <span className="text-[15px] font-medium">{b.name}</span>
              {b.notes && <span className="basis-full text-sm text-graphite-600">{b.notes}</span>}
              {b.url && (
                <a
                  href={b.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-ink underline underline-offset-4 hover:text-graphite-500"
                >
                  Official tickets ↗
                </a>
              )}
            </li>
          ))}
        </ul>
      )}

      {flex?.today && <ReplanToday flex={flex} />}
      <Slot label="Morning" name="morning" day={day} talk={talk} flex={flex} />
      <Slot label="Afternoon" name="afternoon" day={day} talk={talk} flex={flex} />
      <Slot label="Evening" name="evening" day={day} talk={talk} flex={flex} />

      <footer className="flex flex-wrap items-baseline justify-between gap-4 px-6 py-5 md:px-8">
        <span className="text-[15px] text-graphite-600">
          {day.accommodation.type} · {day.accommodation.area} · $
          {Math.round(day.accommodation.est_cost_per_night_usd)}/night
        </span>
        <span className="font-mono text-[13px] tabular-nums">${Math.round(day.daily_total_cost_usd)} / day</span>
      </footer>
      {day.weather_note && (
        <p className="border-t border-line px-6 py-4 text-[15px] leading-[1.45] text-graphite-600 md:px-8">
          <span className="via-label mr-3">Weather</span>
          {day.weather_note}
        </p>
      )}
      {swap && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-linen px-6 py-4 md:px-8">
          <p className="min-w-0 text-[15px] leading-[1.45]">
            <span className="via-label mr-3">{swap.alert === "rain" ? "Rain likely" : "Very hot"}</span>
            Swap {swap.from} for {swap.to}, indoors, in the {swap.slot}?
          </p>
          {onSwap && onDismissSwap ? (
            <div className="flex shrink-0 gap-2">
              <button
                onClick={onDismissSwap}
                disabled={swapLoading}
                className="h-10 rounded border border-graphite-200 px-4 disabled:opacity-50 text-[15px] text-graphite-600 transition-colors hover:border-ink hover:text-ink"
              >
                Keep plan
              </button>
              <button
                onClick={onSwap}
                disabled={swapLoading}
                className="h-10 rounded bg-ink px-4 text-[15px] text-white transition-opacity disabled:opacity-50"
              >
                {swapLoading ? "Swapping…" : "Swap"}
              </button>
            </div>
          ) : (
            <p className="shrink-0 text-[14px] text-graphite-500">An editor can swap it or keep the plan.</p>
          )}
        </div>
      )}
      {day.local_tip && (
        <p className="border-t border-line bg-linen px-6 py-4 text-[15px] leading-[1.45] text-graphite-600 md:px-8">
          <span className="via-label mr-3">Local tip</span>
          {day.local_tip}
        </p>
      )}
      {talk && <DayComments dayNumber={day.day_number} talk={talk} />}
    </article>
  );
}
