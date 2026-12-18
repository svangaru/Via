import type { PrefKey } from "./constants";

/** Slider preferences (0–10, default 5), keyed by the wizard's slider keys. */
export type Preferences = Record<PrefKey, number>;

/** Part-of-day options for arrival/departure timing. */
export type PartOfDay = "Morning" | "Afternoon" | "Evening" | "Late night";

/** Trip form state as collected by the wizard (wire shape). */
export interface TripInput {
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  startCity: string;
  endCity: string;
  returnTrip: boolean;
  groupSize: number;
  groupType: string;
  dietary: string[];
  mobility: boolean;
  budget: number; // USD per person per day
  countries: string[]; // ISO alpha-2 codes (exactly one in v1)
  originAirport: string; // IATA code the traveler departs from
  arrivalAirport: string; // IATA code they fly into
  flightCode: string; // optional, e.g. "AZ609"
  arrivalTime: PartOfDay; // when they land on the first day
  departureTime: PartOfDay; // when they fly out on the last day
  /**
   * Group trips (phase 5.6): each person's own flight times. The planner keeps
   * group plans after the last arrival and before the first departure, and
   * suggests something light for early arrivers and late leavers.
   */
  travelers?: Traveler[];
}

/** One person's flights on a group trip. Null times follow the trip's own. */
export interface Traveler {
  userId: string;
  name: string;
  arrivalTime: PartOfDay | null;
  departureTime: PartOfDay | null;
  arrivalAirport?: string | null;
}

/** Context passed to the generation engines. */
export interface GenerationContext {
  trip: TripInput;
  prefs: Preferences;
}

/** A grounding row pulled from country_experiences for the prompt. */
export interface ExperienceContext {
  id: string;
  name: string;
  city: string;
  /** ISO alpha-2 of the place's country (multi-country trips need it). */
  country_code?: string;
  category: string;
  cost_usd: number;
  hours: number;
  popularity: number;
  lat: number;
  lng: number;
  description: string;
  // Phase 2 details (optional so older fixtures and callers still type-check).
  price_level?: "budget" | "moderate" | "expensive" | "luxury" | null;
  effort?: "easy" | "moderate" | "strenuous" | null;
  best_time_of_day?: string[];
  kid_friendly?: boolean | null;
  wheelchair_accessible?: boolean | null;
  dietary_options?: string[];
  best_months?: number[];
  tags?: string[];
  requires_booking?: boolean;
  book_ahead_days?: number | null;
  booking_url?: string | null;
  booking_notes?: string | null;
  timezone?: string;
  /** Indoor, outdoor or mixed: drives weather swaps. */
  setting?: "indoor" | "outdoor" | "mixed" | null;
}

/** A grounding row pulled from live_events for the prompt. */
export interface EventContext {
  id: string;
  name: string;
  city: string;
  category: string;
  start: string;
  end: string;
  cost_usd: number;
  url: string;
  source: string;
  description: string;
  /** Exact start time (ISO, with offset) when known. */
  starts_at?: string | null;
  /** IANA zone of the venue. */
  timezone?: string;
  /** False when the dates are an estimate (lunar or not yet announced). */
  confirmed?: boolean;
}

export type GenerationEngine = "mock" | "live";
