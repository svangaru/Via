/**
 * Copy for the link-preview images (Open Graph) on invite and share links
 * (phase 5, Dec 18, 2026). Pure: the web app loads the trip, these functions
 * decide what the card says, and the image route draws it.
 *
 * Privacy: the only personal detail on a card is the organizer's first name,
 * taken from their display name. Never the email or its local part, never a
 * surname, never anyone else on the trip.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** First word of a display name, or null when there's no name (we never fall back to the email). */
export function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first.slice(0, 24) : null;
}

/** "May 3 – 12, 2027", "May 30 – Jun 4, 2027" or "Dec 28, 2026 – Jan 3, 2027" from ISO dates. */
export function formatDateRange(startIso: string, endIso: string): string {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const s = `${MONTHS[sm - 1]} ${sd}`;
  if (sy !== ey) return `${s}, ${sy} – ${MONTHS[em - 1]} ${ed}, ${ey}`;
  if (sm !== em) return `${s} – ${MONTHS[em - 1]} ${ed}, ${ey}`;
  if (sd === ed) return `${s}, ${sy}`;
  return `${s} – ${ed}, ${ey}`;
}

/** Cities in route order, each once ("Rome", "Florence", "Venice"). */
export function routeCities(days: { day_number: number; city: string }[]): string[] {
  const out: string[] = [];
  for (const d of [...days].sort((a, b) => a.day_number - b.day_number)) {
    const city = d.city?.trim();
    if (city && !out.includes(city)) out.push(city);
  }
  return out;
}

/** "Rome → Florence → Venice", shortened to the first few plus "+N more". */
export function routeLine(cities: string[], max = 4): string {
  if (cities.length <= max) return cities.join(" → ");
  return `${cities.slice(0, max).join(" → ")} +${cities.length - max} more`;
}

export interface ShareCard {
  /** Small label above the title. */
  eyebrow: string;
  title: string;
  /** Dates or "Dates to be decided". */
  dates: string | null;
  /** One more line: the route, or who's inviting. */
  detail: string | null;
  /** Bottom call to action. */
  cta: string;
  /** Country for the photo (null: plain Via card). */
  countryCode: string | null;
  /** Picks the same photo each time for a trip. */
  photoKey: string;
  /** For the page's <title> and description tags. */
  metaTitle: string;
  metaDescription: string;
}

export const GENERIC_CARD: ShareCard = {
  eyebrow: "via",
  title: "Plan a trip together",
  dates: null,
  detail: "Pick a country, set what you care about, get a day-by-day plan.",
  cta: "via-planner.vercel.app",
  countryCode: null,
  photoKey: "via",
  metaTitle: "Via — AI Travel Planner",
  metaDescription:
    "Pick a country on the globe, tell us what you care about, and get a day-by-day itinerary built from real places and live events.",
};

export interface InviteCardInput {
  tripId: string;
  tripName: string;
  countryCodes: string[];
  countryNames: string[];
  startDate: string;
  endDate: string;
  /** Group trip: dates may still be undecided. Null for an ordinary trip. */
  group: { datesPicked: boolean } | null;
  organizerName: string | null;
}

export function inviteCard(i: InviteCardInput): ShareCard {
  const first = firstName(i.organizerName);
  const datesKnown = !i.group || i.group.datesPicked;
  const dates = datesKnown ? formatDateRange(i.startDate, i.endDate) : "Dates to be decided";
  const where = i.countryNames[0] ?? null;
  const title = i.tripName.trim() || (where ? `A trip to ${where}` : "A group trip");
  const detail = first ? `${first} is inviting you${where ? ` to ${where}` : ""}` : where ? `A trip to ${where}` : null;
  return {
    eyebrow: i.group ? "group trip invite" : "trip invite",
    title,
    dates,
    detail,
    cta: "Join our trip on Via",
    countryCode: i.countryCodes[0] ?? null,
    photoKey: i.tripId,
    metaTitle: `${title} · You're invited · Via`,
    metaDescription: `${first ? `${first} invited you to ${title}` : `You're invited to ${title}`}. ${dates}. Join our trip on Via.`,
  };
}

export interface ShareCardInput {
  tripId: string;
  tripName: string;
  countryCode: string | null;
  countryName: string | null;
  startDate: string;
  endDate: string;
  cities: string[];
}

export function sharedTripCard(i: ShareCardInput): ShareCard {
  const title = i.tripName.trim() || (i.countryName ? `A trip to ${i.countryName}` : "A trip");
  const dates = formatDateRange(i.startDate, i.endDate);
  const route = i.cities.length ? routeLine(i.cities) : null;
  return {
    eyebrow: i.countryName ? `itinerary · ${i.countryName.toLowerCase()}` : "itinerary",
    title,
    dates,
    detail: route,
    cta: "See the day-by-day plan on Via",
    countryCode: i.countryCode,
    photoKey: i.tripId,
    metaTitle: `${title} · Via`,
    metaDescription: `${dates}${route ? `: ${route.replace(/ → /g, ", ")}` : ""}. A day-by-day itinerary made with Via.`,
  };
}
