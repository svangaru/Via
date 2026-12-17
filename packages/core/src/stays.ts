/**
 * How long leisure travelers usually stay in each seeded city on a multi-city
 * trip, at a medium pace. The route planner (packages/ml/src/planner.ts) uses
 * it as each base's target stay: fewer days than `typical` costs points, and
 * staying past twice `typical` costs points. Pace moves the target by a day
 * (relaxed +1, packed -1), never below `min`.
 *
 * `dayTrip`: usually seen as a day out from a nearby base rather than slept
 * in; the planner prefers to fold its places into that base.
 *
 * Researched Dec 16, 2026 from guidebook itineraries (Rough Guides, Lonely
 * Planet, Rick Steves, KimKim "how many days" guides, Japan National Tourism
 * Organization) cross-checked against official average nights per arrival
 * where published (ISTAT, INE Spain, INE Portugal). Official averages run lower
 * (2–4 nights) because they include business and single-city trips, so they
 * were used as a floor, not the target. Figures are judgment calls from those
 * ranges; change them freely. Cities missing here fall back to the planner's
 * pace default.
 */

export interface CityStay {
  /** Days a leisure traveler typically spends here at a medium pace. */
  typical: number;
  /** Fewest days that still make sense as a base. */
  min: number;
  dayTrip?: boolean;
}

const s = (typical: number, min = Math.max(1, typical - 1), dayTrip = false): CityStay =>
  dayTrip ? { typical, min, dayTrip } : { typical, min };

export const CITY_STAYS: Record<string, Record<string, CityStay>> = {
  IT: {
    Rome: s(3, 2), // guides 3–4; ISTAT-cited average 4.2 nights
    Florence: s(3, 2), // guides 2–3 (+ Tuscany day trips); average 2.3 nights
    Venice: s(2, 1), // guides 2; average 2.3 nights
    Naples: s(2, 1),
    Amalfi: s(3, 2), // Amalfi Coast / Sorrento base 3 nights
    Capri: s(1, 1, true), // day trip from Amalfi, Sorrento or Naples
    "Cinque Terre": s(2, 1),
    Milan: s(2, 1), // average 2.2 nights
    Bologna: s(2, 1), // average 2.2 nights
    Siena: s(1, 1), // often a day trip from Florence; 1–2 nights with Tuscany
    Pisa: s(1, 1, true), // half-day stop
    Verona: s(1, 1),
    Como: s(2, 1),
    Dolomites: s(3, 2),
    Sicily: s(4, 3), // a region: 4+ days
    Palermo: s(2, 1),
    Perugia: s(1, 1),
    Alba: s(1, 1),
    Saturnia: s(1, 1),
    Montecatini: s(1, 1),
  },
  FR: {
    Paris: s(4, 3), // guides 3–5
    Versailles: s(1, 1, true),
    Reims: s(1, 1, true), // Champagne day trip from Paris
    "Mont-Saint-Michel": s(1, 1), // overnight recommended over a day trip
    Nice: s(3, 2), // Riviera base
    Cannes: s(1, 1, true),
    Marseille: s(2, 1),
    Avignon: s(2, 1), // Provence base 2–3
    Lyon: s(2, 1),
    Bordeaux: s(2, 1),
    Chamonix: s(2, 1),
    Carcassonne: s(1, 1),
    Verdon: s(1, 1, true),
  },
  ES: {
    Barcelona: s(3, 2), // guides 3; platform-stay average 4.1 nights
    Madrid: s(3, 2), // average 3.4
    Seville: s(3, 2), // average 3.0
    Granada: s(2, 1), // average 2.6
    "Córdoba": s(1, 1), // often a day trip from Seville
    Valencia: s(2, 1), // average 3.9 (beach stays)
    "San Sebastián": s(2, 2), // two nights minimum
    Ronda: s(1, 1),
    "Málaga": s(2, 1),
    Montserrat: s(1, 1, true),
    Pamplona: s(1, 1),
    "Logroño": s(1, 1),
    "Costa Brava": s(2, 1),
  },
  PT: {
    Lisbon: s(3, 2), // guides 3; Lisbon area average 2.3 nights
    Porto: s(3, 2), // guides 2–3
    Sintra: s(1, 1, true),
    Cascais: s(1, 1, true),
    Lagos: s(3, 2), // Algarve: longest average stays, 3.5–3.9 nights
    "Évora": s(1, 1),
    "Peso da Régua": s(2, 1), // Douro Valley
    "Nazaré": s(1, 1, true),
  },
  GR: {
    Athens: s(3, 2), // guides 2–3
    Santorini: s(3, 2),
    Mykonos: s(2, 2),
    Chania: s(3, 2), // western Crete base
    Heraklion: s(2, 1),
    Zakynthos: s(3, 2),
    Nafplio: s(2, 1),
    Kalambaka: s(1, 1), // Meteora
    Delphi: s(1, 1, true),
  },
  TR: {
    Istanbul: s(4, 3), // guides 3–4
    "Göreme": s(3, 2), // Cappadocia 2–3
    "Selçuk": s(1, 1), // Ephesus
    Pamukkale: s(1, 1),
    Fethiye: s(2, 2),
    Antalya: s(2, 2),
    Gaziantep: s(2, 1),
  },
  JP: {
    Tokyo: s(4, 3), // guides 3–5
    Kyoto: s(3, 2),
    Osaka: s(2, 1),
    Hiroshima: s(2, 1), // with Miyajima
    Nara: s(1, 1, true), // day trip from Kyoto or Osaka
    Hakone: s(1, 1),
    Fujiyoshida: s(1, 1),
    Sapporo: s(2, 1),
    Niseko: s(3, 2), // ski stays run longer
  },
  TH: {
    Bangkok: s(3, 2), // guides 2–3
    "Chiang Mai": s(3, 2), // guides 2–3
    Krabi: s(3, 2),
    Phuket: s(3, 2),
    "Ko Pha-ngan": s(3, 2),
    Kanchanaburi: s(2, 1),
    Ayutthaya: s(1, 1, true), // day trip from Bangkok
  },
  MX: {
    "Mexico City": s(4, 3), // guides 4–7
    Oaxaca: s(3, 2),
    Tulum: s(3, 2),
    "Playa del Carmen": s(2, 1),
    Cozumel: s(2, 1),
    Valladolid: s(1, 1),
    Guanajuato: s(2, 1),
    "San Miguel de Allende": s(2, 1),
    Puebla: s(1, 1),
    Creel: s(2, 1), // Copper Canyon
  },
  BR: {
    "Rio de Janeiro": s(4, 3), // guides 4–5
    Salvador: s(3, 2),
    "São Paulo": s(2, 1),
    "Foz do Iguaçu": s(2, 2), // both sides of the falls
    Paraty: s(2, 1),
    "Ouro Preto": s(2, 1),
    Manaus: s(3, 2), // Amazon lodge
    "Lençóis": s(3, 2), // Chapada Diamantina
    Barreirinhas: s(3, 2), // Lençóis Maranhenses
    "Fernando de Noronha": s(3, 3), // most of a day to get there
    "Poconé": s(3, 2), // Pantanal
    Parintins: s(2, 2), // festival
  },
};

function normalize(v: string): string {
  return v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const INDEX = new Map<string, CityStay>();
for (const [cc, cities] of Object.entries(CITY_STAYS)) {
  for (const [city, stay] of Object.entries(cities)) INDEX.set(`${cc}:${normalize(city)}`, stay);
}

export function cityStay(countryCode: string, city: string): CityStay | null {
  return INDEX.get(`${countryCode.toUpperCase()}:${normalize(city)}`) ?? null;
}
