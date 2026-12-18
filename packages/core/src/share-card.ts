import { countryImage, imageIndexFor } from "./country-images";

/**
 * Link-preview tags (Open Graph) for invite and share links (phase 5, Dec 18,
 * 2026). The image is an existing country photo as-is (the 1280 px crop), not
 * a generated card. Pure: the web app loads the trip, these functions decide
 * the title, description and image path.
 *
 * Privacy: the only personal detail is the organizer's first name, taken from
 * their display name. Never the email or its local part, never a surname,
 * never anyone else on the trip.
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
export function routeLine(cities: string[], max = 5): string {
  if (cities.length <= max) return cities.join(" → ");
  return `${cities.slice(0, max).join(" → ")} +${cities.length - max} more`;
}

export interface LinkPreview {
  title: string;
  description: string;
  /** Site-relative path of an existing country photo (made absolute by metadataBase). */
  image: string;
  imageAlt: string;
}

/** The photo used when a link shows no trip (dead links, group trips with no country yet). */
const FALLBACK_COUNTRY = "IT";

/** The country's 1280 px photo, the same one each time for a trip; the fallback country's when it has none. */
export function previewPhoto(countryCode: string | null, key: string): string {
  const img = (countryCode && countryImage(countryCode, imageIndexFor(key))) || countryImage(FALLBACK_COUNTRY, 0)!;
  return img.src.replace("-640.jpg", "-1280.jpg");
}

export const GENERIC_PREVIEW: LinkPreview = {
  title: "Via — AI Travel Planner",
  description:
    "Pick a country on the globe, tell us what you care about, and get a day-by-day itinerary built from real places and live events.",
  image: previewPhoto(null, "via"),
  imageAlt: "A town in Italy",
};

export interface InvitePreviewInput {
  tripId: string;
  countryCode: string | null;
  countryName: string | null;
  startDate: string;
  endDate: string;
  /** Group trip: its name, and whether the dates are picked. Null for an ordinary trip. */
  group: { name: string; datesPicked: boolean } | null;
  organizerName: string | null;
}

/** /join/<token>: "Join our Italy trip on Via" (or the group's name); dates and the organizer's first name. */
export function invitePreview(i: InvitePreviewInput): LinkPreview {
  const first = firstName(i.organizerName);
  const datesKnown = !i.group || i.group.datesPicked;
  const dates = datesKnown ? formatDateRange(i.startDate, i.endDate) : "Dates to be decided";
  const title = i.group?.name.trim() || (i.countryName ? `Join our ${i.countryName} trip on Via` : "Join our trip on Via");
  return {
    title,
    description: `${dates}${first ? ` · Organized by ${first}` : ""}. Join our trip on Via.`,
    image: previewPhoto(i.countryCode, i.tripId),
    imageAlt: i.countryName ? `A photo of ${i.countryName}` : "A town in Italy",
  };
}

export interface SharePreviewInput {
  tripId: string;
  tripName: string;
  countryCode: string | null;
  countryName: string | null;
  startDate: string;
  endDate: string;
  cities: string[];
}

/** /share/<token>: the trip's name; dates and the cities on the route. */
export function sharePreview(i: SharePreviewInput): LinkPreview {
  const title = i.tripName.trim() || (i.countryName ? `A trip to ${i.countryName}` : "A trip on Via");
  const dates = formatDateRange(i.startDate, i.endDate);
  return {
    title,
    description: `${dates}${i.cities.length ? ` · ${routeLine(i.cities)}` : ""}`,
    image: previewPhoto(i.countryCode, i.tripId),
    imageAlt: i.countryName ? `A photo of ${i.countryName}` : "A town in Italy",
  };
}
