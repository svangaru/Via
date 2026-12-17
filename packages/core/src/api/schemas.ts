import { z } from "zod";
import { addDays, toIsoDate } from "../dates";

const prefValue = z.number().int().min(0).max(10);

export const preferencesSchema = z.object({
  food: prefValue,
  nature: prefValue,
  city: prefValue,
  music: prefValue,
  beach: prefValue,
  culture: prefValue,
  nightlife: prefValue,
  wellness: prefValue,
  photography: prefValue,
  adventure: prefValue,
  wildlife: prefValue,
  pace: prefValue,
  local: prefValue,
  minCost: prefValue,
  minFlights: prefValue,
  accomStyle: prefValue,
  accomType: prefValue,
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

/** Three-letter IATA airport code, e.g. JFK or FCO. */
export const AIRPORT_CODE = /^[A-Z]{3}$/;
const airportCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(AIRPORT_CODE, "enter a 3-letter airport code, e.g. JFK");

const partOfDay = z.enum(["Morning", "Afternoon", "Evening", "Late night"]);

export const tripInputSchema = z
  .object({
    startDate: isoDate,
    endDate: isoDate,
    startCity: z.string().min(1).max(100),
    endCity: z.string().max(100).default(""),
    returnTrip: z.boolean().default(true),
    groupSize: z.number().int().min(1).max(20),
    groupType: z.string().max(50),
    dietary: z.array(z.string().max(50)).default([]),
    mobility: z.boolean().default(false),
    budget: z.number().min(20).max(5000),
    // One country per trip in v1.
    countries: z.array(z.string().length(2)).length(1),
    originAirport: airportCode,
    arrivalAirport: airportCode,
    flightCode: z.string().max(16).default(""),
    arrivalTime: partOfDay.default("Morning"),
    departureTime: partOfDay.default("Morning"),
  })
  // Plain string compare works for YYYY-MM-DD.
  .refine((t) => t.endDate > t.startDate, {
    message: "end date must be after start date",
    path: ["endDate"],
  })
  // The server doesn't know the traveler's zone, so allow one day behind UTC.
  .refine((t) => t.startDate >= addDays(toIsoDate(new Date()), -1), {
    message: "start date can't be in the past",
    path: ["startDate"],
  });

/** Draft trip save: trip fields + preferences, used by the wizard as it advances. */
export const saveTripSchema = z.object({
  trip: tripInputSchema,
  prefs: preferencesSchema,
});

export const generateSchema = z.object({
  tripId: z.string().uuid(),
  engine: z.enum(["mock", "live"]).default("live"),
  /** The plan the traveler picked (phase 4.5); without it the planner plans afresh. */
  optionId: z.string().uuid().optional(),
});

export const regenerateDaySchema = z.object({
  dayNumber: z.number().int().positive(),
  lockedDayNumbers: z.array(z.number().int().positive()).default([]),
});

export type SaveTripBody = z.infer<typeof saveTripSchema>;
