import { addDays, daysBetween } from "../dates";
import { countryFlavor } from "../constants";
import type { GenerationContext, ExperienceContext, EventContext } from "../types";

/**
 * Builds the Claude request for an itinerary in three parts, ordered so the
 * stable parts form a cacheable prefix (prompt caching is a prefix match):
 *
 *  1. `instructions`: the same for every request (role, rules, output shape).
 *  2. `catalog`: the curated places for the trip's countries, sorted so the
 *     same countries always give byte-identical text.
 *  3. `user`: everything about this trip (dates, people, sliders, the
 *     planner's route and day plan, events, already-fixed days).
 *
 * Callers put 1 and 2 in system blocks with cache_control and 3 in the user
 * message. Nothing trip-specific may go into 1 or 2, or the cache never hits.
 */

export interface PromptParts {
  instructions: string;
  catalog: string;
  user: string;
}

const OUTPUT_SHAPE = `[{"day_number":1,"date":"YYYY-MM-DD","country":"...","city":"...","day_theme":"...","morning":{"activity":"...","location":"...","duration_hours":3,"cost_usd":0,"tips":"..."},"afternoon":{...},"evening":{...},"transport_from_previous":null,"accommodation":{"type":"hotel","name":"...","area":"...","est_cost_per_night_usd":0},"daily_total_cost_usd":0,"local_tip":"...","event_highlight":null}]`;

export const ITINERARY_INSTRUCTIONS = `You are Via's travel writer. A route planner has already chosen the cities, how many nights go to each, the travel days, and which curated place fits each part of each day. Your job is to turn that plan into an itinerary a traveler would enjoy reading and can follow.

How to use the plan:
- Keep the route, the city for each day, and the travel days exactly as planned. Do not add or drop cities.
- A slot naming a place: use that place, with its exact catalog name as the activity. You may swap it for another catalog place in the same city when that clearly suits the traveler better (their sliders, the season, the time of day), but keep most of the plan.
- A slot in [brackets] is a note, not a place: write a concrete suggestion for it (a neighborhood to walk, a kind of dinner, a market, a viewpoint). Keep it modest and plausible; do not invent ticketed attractions.
- "(continues)" means the morning place takes most of the day: write the afternoon as more time there or a light follow-on nearby.
- Arrival and departure days are light. Nothing goes after the flight home except "On your way home".
- Travel days: put the journey in transport_from_previous ({"mode","duration","cost_usd","booking_note"}) and keep the rest of that day near the station or hotel.
- Weave in a listed event only when its city and dates match the day. For an event marked dates_unconfirmed, say in that slot's tips to check the dates before booking around it.

Rules for every day:
- Costs in USD per person, scaled to the traveler's daily budget. daily_total_cost_usd is the three slots plus the night's stay plus any travel that day.
- Respect diet, mobility and kids: with kids skip places marked kids:false; with mobility needs skip wheelchair:false and strenuous places.
- For places with book_ahead_days, say in that slot's tips how far ahead to book.
- Tips and local_tip: one or two short sentences each, specific to the place. No filler.
- Never use semicolons in any text you write. Use a full stop or a comma instead.
- The last day has no accommodation: use {"type":"none","name":"No stay needed","area":"","est_cost_per_night_usd":0}.

Respond with ONLY a raw JSON array (no markdown, no prose), one object per requested day, in this exact shape:
${OUTPUT_SHAPE}`;

/** Catalog text for a set of places: deterministic for the same rows. */
export function buildCatalog(experiences: ExperienceContext[]): string {
  const rows = [...experiences]
    .sort(
      (a, b) =>
        (a.country_code ?? "").localeCompare(b.country_code ?? "") ||
        a.city.localeCompare(b.city) ||
        a.name.localeCompare(b.name),
    )
    .map((e) => ({
      name: e.name,
      ...(e.country_code ? { country: e.country_code } : {}),
      city: e.city,
      category: e.category,
      cost_usd: e.cost_usd,
      hours: e.hours,
      ...(e.tags?.length ? { tags: [...e.tags].sort() } : {}),
      ...(e.effort ? { effort: e.effort } : {}),
      ...(e.best_time_of_day?.length ? { best_time: e.best_time_of_day } : {}),
      ...(e.best_months?.length ? { best_months: e.best_months } : {}),
      ...(e.kid_friendly === false ? { kids: false } : {}),
      ...(e.wheelchair_accessible != null ? { wheelchair: e.wheelchair_accessible } : {}),
      ...(e.requires_booking ? { book_ahead_days: e.book_ahead_days ?? 1 } : {}),
      ...(e.booking_notes ? { booking: e.booking_notes } : {}),
    }));
  return `CATALOG (curated places; use these exact names):\n${rows.map((r) => JSON.stringify(r)).join("\n")}`;
}

export function buildItineraryPrompt(
  ctx: GenerationContext,
  experiences: ExperienceContext[],
  events: EventContext[],
  opts: {
    /** The planner's route and day plan (planForPrompt output). */
    plan?: string;
    dayStart?: number;
    dayEnd?: number;
    lockedSummary?: string;
    /** Set on the retry after a response failed validation. */
    validationError?: string;
  } = {},
): PromptParts {
  const { trip, prefs } = ctx;
  const totalDays = daysBetween(trip.startDate, trip.endDate);
  const dayStart = opts.dayStart ?? 1;
  const dayEnd = opts.dayEnd ?? totalDays;
  const count = dayEnd - dayStart + 1;
  const firstDate = addDays(trip.startDate, dayStart - 1);
  const countryNames = trip.countries.map((c) => countryFlavor(c).name).join(", ");
  const endCity = trip.returnTrip ? trip.startCity : trip.endCity || trip.startCity;

  const eventsCtx = events.map((e) => ({
    name: e.name,
    city: e.city,
    start: e.start,
    end: e.end,
    cost_usd: e.cost_usd,
    ...(e.confirmed === false ? { dates_unconfirmed: true } : {}),
  }));

  const lines = [
    count === totalDays
      ? `Write a ${totalDays}-day ${countryNames} itinerary: ${count} day objects, day_number 1 to ${totalDays}.`
      : `Write day ${dayStart === dayEnd ? dayStart : `${dayStart}–${dayEnd}`} of a ${totalDays}-day ${countryNames} itinerary: ${count} day object${count === 1 ? "" : "s"}, starting at day_number ${dayStart}.`,
    `Dates run in order from ${firstDate}.`,
    "",
    `TRIP: ${trip.startDate} to ${trip.endDate}. Start city: ${trip.startCity || "(planner's choice)"}. End city: ${endCity || "(planner's choice)"}. Group: ${trip.groupSize} (${trip.groupType}). Budget per person per day: $${trip.budget}.`,
    `FLIGHTS: lands at ${trip.arrivalAirport || "the arrival airport"} on ${trip.startDate} (${trip.arrivalTime.toLowerCase()})${trip.flightCode ? `, flight ${trip.flightCode}` : ""}; flies home${trip.originAirport ? ` to ${trip.originAirport}` : ""} from the final city on ${trip.endDate} (${trip.departureTime.toLowerCase()}).`,
    ...(trip.travelers?.length
      ? [
          `GROUP FLIGHTS (the plan already starts after the last arrival and ends before the first departure; keep the bracketed notes for early arrivers and late leavers): ${trip.travelers
            .map((t) => `${t.name} lands ${(t.arrivalTime ?? trip.arrivalTime).toLowerCase()}, leaves ${(t.departureTime ?? trip.departureTime).toLowerCase()}`)
            .join("; ")}.`,
        ]
      : []),
    `DIET: ${trip.dietary.join(", ") || "none"}. MOBILITY NEEDS: ${trip.mobility ? "yes" : "no"}.`,
    `SLIDERS (0 = not interested, 10 = top priority): food ${prefs.food}, nature ${prefs.nature}, city ${prefs.city}, music ${prefs.music}, beach ${prefs.beach}, culture ${prefs.culture}, nightlife ${prefs.nightlife}, wellness ${prefs.wellness}, photography ${prefs.photography}; pace ${prefs.pace} (0 relaxed, 10 packed); discovery ${prefs.local} (0 famous sights, 10 hidden gems); budget sensitivity ${prefs.minCost}; flight aversion ${prefs.minFlights}.`,
  ];
  if (opts.plan) lines.push("", "PLAN (from the route planner):", opts.plan);
  if (opts.lockedSummary) lines.push("", `ALREADY-FIXED DAYS (keep the route consistent with them): ${opts.lockedSummary}`);
  if (eventsCtx.length) lines.push("", `EVENTS during the trip: ${JSON.stringify(eventsCtx)}`);
  if (opts.validationError) {
    lines.push("", `Your previous answer failed validation: ${opts.validationError}`, "Return ONLY the corrected raw JSON array.");
  }

  return { instructions: ITINERARY_INSTRUCTIONS, catalog: buildCatalog(experiences), user: lines.join("\n") };
}

/** One string for the debug log (itineraries.rawPrompt). */
export function promptForLog(parts: PromptParts): string {
  return `${parts.instructions}\n\n${parts.catalog}\n\n---\n${parts.user}`;
}
