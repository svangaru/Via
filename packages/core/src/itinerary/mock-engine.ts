import { addDays, daysBetween, dateOverlaps } from "../dates";
import { CATEGORY_TO_PREF, countryFlavor } from "../constants";
import type {
  GenerationContext,
  ExperienceContext,
  EventContext,
} from "../types";
import type { Itinerary, ItineraryDay } from "./schema";

/**
 * Deterministic, preference-weighted itinerary generator. Ported from the
 * prototype's `mockGenerate`, but operating on DB grounding rows instead of an
 * inlined array. Used as the dev default (GENERATION_ENGINE=mock) and as the
 * runtime fallback when the live API errors — so it never spends tokens.
 */

const EVENING_CATEGORIES = ["nightlife", "music", "concert", "food", "food_festival"];

interface ScoredExperience extends ExperienceContext {
  score: number;
}

/** How far a day can reach from its base city for a borrowed activity. */
const DAY_TRIP_KM = 120;

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** A generic slot used when a city has nothing left nearby. */
function freeTime(city: string, slot: "morning" | "afternoon" | "evening"): ScoredExperience {
  const evening = slot === "evening";
  return {
    id: `free-${city}-${slot}`,
    name: evening ? `Dinner in ${city}` : `Free time in ${city}`,
    city,
    category: evening ? "food" : "city",
    cost_usd: evening ? 35 : 0,
    hours: evening ? 2 : 3,
    popularity: 0,
    lat: 0,
    lng: 0,
    description: evening
      ? "Pick a trattoria near where you're staying. Ask your host for their local."
      : "Unplanned time to wander, rest, or go back to a favourite spot.",
    score: 0,
  };
}

export function mockGenerate(
  ctx: GenerationContext,
  experiences: ExperienceContext[],
  events: EventContext[],
  countryCode = "IT",
): Itinerary {
  const { trip, prefs } = ctx;
  const flavor = countryFlavor(countryCode);
  const totalDays = daysBetween(trip.startDate, trip.endDate);
  if (experiences.length === 0) return [];

  const styleMult = prefs.accomStyle >= 7 ? 1.6 : prefs.accomStyle <= 3 ? 0.6 : 1;
  const costMult = (1.3 - prefs.minCost / 20) * styleMult;

  const tripMonth = Number(trip.startDate.slice(5, 7));
  const scored: ScoredExperience[] = experiences
    .map((e) => {
      const prefKey = CATEGORY_TO_PREF[e.category];
      const w = (prefKey ? prefs[prefKey] : 4) / 10;
      const localBoost = prefs.local >= 7 && e.popularity < 8.8 ? 1.2 : 1;
      // Out of season (e.g. ski days on a June trip) is a last resort.
      const season = e.best_months?.length && !e.best_months.includes(tripMonth) ? 0.2 : 1;
      return { ...e, score: w * e.popularity * localBoost * season };
    })
    .sort((a, b) => b.score - a.score);

  // Rough centre of each city, from its experiences.
  const cityCentre: Record<string, { lat: number; lng: number }> = {};
  for (const c of new Set(experiences.map((e) => e.city))) {
    const pts = experiences.filter((e) => e.city === c);
    cityCentre[c] = {
      lat: pts.reduce((s, e) => s + e.lat, 0) / pts.length,
      lng: pts.reduce((s, e) => s + e.lng, 0) / pts.length,
    };
  }
  // Days' worth of things to do in and around a city (about three a day).
  const capacityOf = (c: string) =>
    Math.max(
      1,
      Math.ceil(experiences.filter((e) => e.city === c || distanceKm(cityCentre[c], e) <= DAY_TRIP_KM).length / 3),
    );

  // Pick bases by aggregate score. Pace sets the minimum number of bases; more
  // are added while the chosen ones can't fill the trip. Cities within day-trip
  // reach of a chosen base are covered by it, so they're skipped.
  const cityScores: Record<string, number> = {};
  scored.forEach((e) => {
    cityScores[e.city] = (cityScores[e.city] ?? 0) + e.score;
  });
  const paceCities = prefs.pace >= 7 ? 3.0 : prefs.pace <= 3 ? 2.0 : 2.5;
  const numCities = Math.max(1, Math.min(6, Math.round(totalDays / paceCities)));
  const maxCities = Math.max(1, Math.min(6, totalDays));
  const cities: string[] = [];
  let room = 0;
  for (const [c] of Object.entries(cityScores).sort((a, b) => b[1] - a[1])) {
    if (cities.length >= maxCities) break;
    if (cities.length >= numCities && room >= totalDays) break;
    if (cities.some((b) => distanceKm(cityCentre[b], cityCentre[c]) <= DAY_TRIP_KM)) continue;
    cities.push(c);
    room += capacityOf(c);
  }

  // Geographic ordering north→south, reversed if starting in the south.
  cities.sort((a, b) => cityCentre[b].lat - cityCentre[a].lat);
  const startLower = (trip.startCity || "").toLowerCase();
  if (["naples", "palermo", "sicily", "amalfi", "bari"].some((s) => startLower.includes(s))) {
    cities.reverse();
  }

  // One day per base first, then extra days round-robin to bases that still
  // have things to do, best-scoring first.
  const capacity = cities.map(capacityOf);
  const byScore = [...cities.keys()].sort((x, y) => cityScores[cities[y]] - cityScores[cities[x]]);
  const daysFor = cities.map(() => 1);
  let left = totalDays - cities.length;
  while (left > 0) {
    const open = byScore.filter((i) => daysFor[i] < capacity[i]);
    for (const i of open.length ? open : byScore) {
      if (left === 0) break;
      daysFor[i]++;
      left--;
    }
  }
  const alloc = cities.map((c, i) => ({ city: c, days: daysFor[i] }));

  const used = new Set<string>();
  const pickFor = (city: string, slot: "morning" | "afternoon" | "evening"): ScoredExperience => {
    const prefer = (pool: ScoredExperience[]) =>
      slot === "evening" ? (pool.find((e) => EVENING_CATEGORIES.includes(e.category)) ?? pool[0]) : pool[0];

    // 1. This city. 2. A day trip: the best unused place within reach.
    // 3. Free time in the city. Never a place on the other side of the country.
    let pick = prefer(scored.filter((e) => e.city === city && !used.has(e.id)));
    if (!pick) {
      const centre = cityCentre[city];
      pick = prefer(
        scored.filter((e) => !used.has(e.id) && centre && distanceKm(centre, e) <= DAY_TRIP_KM),
      );
    }
    if (!pick) return freeTime(city, slot);
    used.add(pick.id);
    return pick;
  };

  const slotCost = (e: ExperienceContext) => Math.round(e.cost_usd * costMult);
  const days: ItineraryDay[] = [];
  let dayNum = 1;

  alloc.forEach((a, ci) => {
    for (let i = 0; i < a.days; i++) {
      const date = addDays(trip.startDate, dayNum - 1);
      const morning = pickFor(a.city, "morning");
      const afternoon = pickFor(a.city, "afternoon");
      const evening = pickFor(a.city, "evening");
      const ev = events.find((e) => e.city === a.city && dateOverlaps(date, e.start, e.end));

      const transport =
        i === 0 && ci > 0
          ? {
              mode: flavor.transportMode,
              duration: "1.5–3h",
              cost_usd: Math.round(35 * costMult),
              booking_note: flavor.transportNote,
            }
          : null;

      const accomBase = prefs.accomStyle >= 7 ? 220 : prefs.accomStyle <= 3 ? 45 : 110;
      const accomType =
        prefs.accomType >= 6
          ? prefs.accomStyle <= 3
            ? "guesthouse"
            : "airbnb"
          : prefs.accomStyle <= 3
            ? "hostel"
            : "hotel";

      const eveningCost = ev ? ev.cost_usd : slotCost(evening);
      days.push({
        day_number: dayNum,
        date,
        country: flavor.name,
        city: a.city,
        day_theme: `${morning.category === "hike" ? "Trails & " : ""}${a.city} — ${morning.name
          .split(" ")
          .slice(0, 3)
          .join(" ")}`,
        morning: {
          activity: morning.name,
          location: morning.city,
          duration_hours: morning.hours,
          cost_usd: slotCost(morning),
          tips: morning.description,
        },
        afternoon: {
          activity: afternoon.name,
          location: afternoon.city,
          duration_hours: afternoon.hours,
          cost_usd: slotCost(afternoon),
          tips: afternoon.description,
        },
        evening: {
          activity: ev && evening.category !== "concert" ? ev.name : evening.name,
          location: a.city,
          duration_hours: 3,
          cost_usd: eveningCost,
          tips: ev ? ev.description : evening.description,
        },
        transport_from_previous: transport,
        accommodation: {
          type: accomType,
          name: `${a.city} ${accomType === "airbnb" ? "apartment" : accomType}`,
          area: flavor.accomArea,
          est_cost_per_night_usd: Math.round(accomBase * costMult),
        },
        daily_total_cost_usd: Math.round(
          slotCost(morning) + slotCost(afternoon) + eveningCost + accomBase * costMult + 45 * costMult,
        ),
        local_tip: flavor.localTips[dayNum % flavor.localTips.length],
        event_highlight: ev ? { name: ev.name, url: ev.url, source: ev.source } : null,
      });
      dayNum++;
    }
  });

  // A late arrival "wastes" Day 1 — make it a relaxed arrival day.
  const lateArrival = trip.arrivalTime === "Evening" || trip.arrivalTime === "Late night";
  if (lateArrival && days.length > 0) {
    const d0 = days[0];
    const accomBase = prefs.accomStyle >= 7 ? 220 : prefs.accomStyle <= 3 ? 45 : 110;
    d0.day_theme = `Arrival in ${d0.city}`;
    d0.morning = {
      activity: `Arrive at ${trip.arrivalAirport || "the airport"} & transfer`,
      location: d0.city,
      duration_hours: 2,
      cost_usd: Math.round(40 * costMult),
      tips: "Airport transfer to your accommodation — take it easy after the flight.",
    };
    d0.afternoon = {
      activity: "Check in & settle in",
      location: d0.city,
      duration_hours: 2,
      cost_usd: 0,
      tips: "Drop bags, freshen up, and get your bearings in the neighbourhood.",
    };
    d0.daily_total_cost_usd = Math.round(
      d0.morning.cost_usd + d0.evening.cost_usd + accomBase * costMult + 25 * costMult,
    );
    d0.local_tip = `You land in the ${trip.arrivalTime.toLowerCase()} — Day 1 is kept light on purpose.`;
  }

  return days;
}
