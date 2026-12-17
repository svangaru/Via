import type { ExperienceSeed } from "./types";
import { DETAILS, type ExperienceDetails } from "./details";
import { MORE_DETAILS } from "../countries/more";

/**
 * Fills the Phase 2 fields for a seeded experience: sensible defaults derived
 * from category, cost, duration and popularity, then hand-checked details from
 * ./details.ts on top (booking rules, tags, accessibility, dietary options).
 */

export type Setting = "indoor" | "outdoor" | "mixed";
export type PriceLevel = "budget" | "moderate" | "expensive" | "luxury";
export type GroupFit = "solo" | "couple" | "friends" | "family";
export type Effort = "easy" | "moderate" | "strenuous";
export type TimeOfDay = "morning" | "afternoon" | "evening" | "night";
export type TagSlug = "romantic" | "hidden-gem" | "iconic" | "photogenic" | "local-favorite";
/** Trip modes (Phase 10) a seeded place can be derived into; the rest need their own data. */
export type DerivedMode = "relaxing" | "cultural" | "romantic" | "photography" | "skiing";

export interface EnrichedFields {
  setting: Setting;
  priceLevel: PriceLevel;
  groupFit: GroupFit[];
  effort: Effort;
  bestTimeOfDay: TimeOfDay[];
  kidFriendly: boolean;
  wheelchairAccessible: boolean | null;
  dietaryOptions: string[];
  bestMonths: number[];
  requiresBooking: boolean;
  bookAheadDays: number | null;
  bookingUrl: string | null;
  bookingNotes: string | null;
  timezone: string;
  tags: TagSlug[];
  modes: DerivedMode[];
}

/** Per person, USD: under $15 · $15–50 · $50–120 · over $120. */
export function priceLevelFor(costUsd: number): PriceLevel {
  if (costUsd < 15) return "budget";
  if (costUsd <= 50) return "moderate";
  if (costUsd <= 120) return "expensive";
  return "luxury";
}

/** Default IANA zone per country; CITY_TIMEZONES overrides it per city. */
export const COUNTRY_TIMEZONES: Record<string, string> = {
  IT: "Europe/Rome",
  FR: "Europe/Paris",
  ES: "Europe/Madrid",
  PT: "Europe/Lisbon",
  GR: "Europe/Athens",
  TR: "Europe/Istanbul",
  JP: "Asia/Tokyo",
  TH: "Asia/Bangkok",
  BR: "America/Sao_Paulo",
  MX: "America/Mexico_City",
};

/** Cities outside their country's default zone, keyed `CC:City`. */
const CITY_TIMEZONES: Record<string, string> = {
  "BR:Salvador": "America/Bahia",
  "BR:Lençóis": "America/Bahia",
  "BR:Barreirinhas": "America/Fortaleza",
  "BR:Fernando de Noronha": "America/Noronha",
  "BR:Manaus": "America/Manaus",
  "BR:Parintins": "America/Manaus",
  "BR:Poconé": "America/Cuiaba",
  "MX:Valladolid": "America/Cancun",
  "MX:Tulum": "America/Cancun",
  "MX:Cozumel": "America/Cancun",
  "MX:Playa del Carmen": "America/Cancun",
  "MX:Creel": "America/Chihuahua",
  "MX:Mérida": "America/Merida",
  "MX:Bacalar": "America/Cancun",
  "MX:Los Cabos": "America/Mazatlan",
  "ES:Tenerife": "Atlantic/Canary",
  "BR:Itacaré": "America/Bahia",
  "BR:Trancoso": "America/Bahia",
  "BR:Maceió": "America/Maceio",
  "BR:Natal": "America/Fortaleza",
  "MX:Holbox": "America/Cancun",
  "MX:Isla Mujeres": "America/Cancun",
  "BR:Jericoacoara": "America/Fortaleza",
  "BR:Recife": "America/Recife",
  "BR:Bonito": "America/Campo_Grande",
  "PT:Funchal": "Atlantic/Madeira",
  "PT:Ponta Delgada": "Atlantic/Azores",
};

export function timezoneFor(countryCode: string, city: string): string {
  return CITY_TIMEZONES[`${countryCode}:${city}`] ?? COUNTRY_TIMEZONES[countryCode] ?? "UTC";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Jul", "August" → 7, 8. Undefined when nothing parses, so the caller falls back. */
export function monthsFrom(names: string[] | undefined): number[] | undefined {
  const months = (names ?? [])
    .map((n) => MONTHS.indexOf(n.trim().slice(0, 3).toLowerCase()) + 1)
    .filter((m) => m > 0);
  return months.length ? [...new Set(months)].sort((a, b) => a - b) : undefined;
}

/** Beach and swim season by country (empty = no strong season). */
const BEACH_MONTHS: Record<string, number[]> = {
  IT: [6, 7, 8, 9],
  FR: [6, 7, 8, 9],
  ES: [6, 7, 8, 9],
  PT: [6, 7, 8, 9],
  GR: [6, 7, 8, 9],
  TR: [6, 7, 8, 9],
  TH: [11, 12, 1, 2, 3, 4],
  MX: [11, 12, 1, 2, 3, 4],
  BR: [12, 1, 2, 3, 4],
};

const OUTDOOR = new Set(["hike", "nature", "scenic", "photography", "beach", "swimming", "adventure", "skiing", "wildlife"]);
const ADULT_HINT = /wine|tasting|aperitivo|\bbars?\b|bar hop|mezcal|raki|port wine|champagne|after dark|rooftop|full moon|late-night|nightlife/i;
const MUSEUM_HINT = /museum|gallery|louvre|prado|\bmet\b|uffizi|supper|borghese|vatican|cité du vin/i;

function defaultEffort(e: ExperienceSeed): Effort {
  if (e.category === "hike") return e.hours >= 4 ? "strenuous" : "moderate";
  if (e.category === "adventure" || e.category === "skiing") return "strenuous";
  if (OUTDOOR.has(e.category) || e.category === "city" || e.category === "cultural") {
    return e.hours >= 4 ? "moderate" : "easy";
  }
  return "easy";
}

function defaultSetting(e: ExperienceSeed): Setting {
  if (MUSEUM_HINT.test(e.name)) return "indoor";
  if (OUTDOOR.has(e.category)) return "outdoor";
  return "mixed";
}

function defaultTimes(e: ExperienceSeed): TimeOfDay[] {
  const n = e.name;
  if (/dawn|sunrise|balloon/i.test(n)) return ["morning"];
  if (/sunset|dusk|after dark/i.test(n)) return ["evening"];
  switch (e.category) {
    case "nightlife":
      return ["evening", "night"];
    case "concert":
    case "music":
      return ["evening"];
    case "hike":
      return ["morning"];
    case "beach":
    case "swimming":
      return ["morning", "afternoon"];
    case "photography":
      return ["morning", "evening"];
    case "wellness":
      return ["afternoon"];
    case "food":
    case "food_festival":
      return /dinner|crawl|bar|late/i.test(n) ? ["evening"] : ["afternoon", "evening"];
    default:
      return ["morning", "afternoon"];
  }
}

function defaultTags(e: ExperienceSeed): TagSlug[] {
  const tags = new Set<TagSlug>();
  if (e.pop >= 9.4) tags.add("iconic");
  if (e.pop <= 8.4 && e.category !== "nightlife") tags.add("hidden-gem");
  if (e.category === "photography" || e.category === "scenic" || /sunset|dawn|cliff|canyon|caldera|lagoon|viewpoint/i.test(e.name)) {
    tags.add("photogenic");
  }
  if (/sunset|gondola|villa|caldera|dinner|cruise|lagoon|wine/i.test(e.name)) tags.add("romantic");
  if ((e.category === "food" && e.pop < 9.3) || /market|tapas|bouchon|street food/i.test(e.name)) {
    tags.add("local-favorite");
  }
  return [...tags];
}

const RELAXING = new Set(["beach", "swimming", "wellness", "scenic"]);
const CULTURAL = new Set(["cultural", "spiritual", "city", "food", "food_festival", "music", "concert", "event"]);

/**
 * Which trip modes a place suits, from its category and tags. Keep in step with
 * the backfill in migration 20261218120000_phase3_usage_audit_trip_modes.
 */
export function modesFor(category: string, tags: readonly TagSlug[]): DerivedMode[] {
  const modes: DerivedMode[] = [];
  if (RELAXING.has(category)) modes.push("relaxing");
  if (CULTURAL.has(category)) modes.push("cultural");
  if (tags.includes("romantic")) modes.push("romantic");
  if (category === "photography" || tags.includes("photogenic")) modes.push("photography");
  if (category === "skiing") modes.push("skiing");
  return modes;
}

export function enrichExperience(countryCode: string, e: ExperienceSeed): EnrichedFields {
  const d: ExperienceDetails = DETAILS[e.name] ?? MORE_DETAILS[e.name] ?? {};
  const effort = d.effort ?? defaultEffort(e);
  const kidFriendly = d.kidFriendly ?? !(ADULT_HINT.test(e.name) || e.category === "nightlife" || effort === "strenuous");
  const groupFit: GroupFit[] =
    d.groupFit ??
    (e.category === "nightlife"
      ? ["solo", "couple", "friends"]
      : kidFriendly
        ? ["solo", "couple", "friends", "family"]
        : ["solo", "couple", "friends"]);

  const tags = new Set<TagSlug>([...defaultTags(e), ...(d.addTags ?? [])]);
  for (const t of d.removeTags ?? []) tags.delete(t);

  return {
    setting: d.setting ?? defaultSetting(e),
    priceLevel: priceLevelFor(e.cost),
    groupFit,
    effort,
    bestTimeOfDay: d.bestTimeOfDay ?? defaultTimes(e),
    kidFriendly,
    wheelchairAccessible: d.wheelchairAccessible ?? null,
    dietaryOptions: d.dietaryOptions ?? [],
    bestMonths:
      d.bestMonths ??
      monthsFrom(e.bestSeason) ??
      (e.category === "beach" || e.category === "swimming" ? (BEACH_MONTHS[countryCode] ?? []) : []),
    requiresBooking: d.booking !== undefined,
    bookAheadDays: d.booking?.aheadDays ?? null,
    bookingUrl: d.booking?.url ?? null,
    bookingNotes: d.booking?.notes ?? null,
    timezone: timezoneFor(countryCode, e.city),
    tags: [...tags],
    modes: modesFor(e.category, [...tags]),
  };
}
