/**
 * Arrival airports per live country: the international airports a trip is
 * likely to start at. `city` is the seeded city the airport serves, so picking
 * an airport can also set the trip's start city.
 */
export interface Airport {
  code: string;
  name: string;
  city: string;
}

const a = (code: string, name: string, city: string): Airport => ({
  code,
  name,
  city,
});

export const ARRIVAL_AIRPORTS: Record<string, Airport[]> = {
  IT: [
    a("FCO", "Rome Fiumicino", "Rome"),
    a("CIA", "Rome Ciampino", "Rome"),
    a("MXP", "Milan Malpensa", "Milan"),
    a("LIN", "Milan Linate", "Milan"),
    a("VCE", "Venice Marco Polo", "Venice"),
    a("FLR", "Florence Peretola", "Florence"),
    a("PSA", "Pisa Galileo Galilei", "Florence"),
    a("NAP", "Naples Capodichino", "Naples"),
    a("BLQ", "Bologna Marconi", "Bologna"),
    a("VRN", "Verona Villafranca", "Verona"),
    a("TRN", "Turin Caselle", "Turin"),
    a("PMO", "Palermo Falcone-Borsellino", "Palermo"),
    a("CTA", "Catania Fontanarossa", "Taormina"),
    a("BRI", "Bari Karol Wojtyła", "Matera"),
    a("BDS", "Brindisi Salento", "Lecce"),
  ],
  FR: [
    a("CDG", "Paris Charles de Gaulle", "Paris"),
    a("ORY", "Paris Orly", "Paris"),
    a("NCE", "Nice Côte d'Azur", "Nice"),
    a("LYS", "Lyon Saint-Exupéry", "Lyon"),
    a("MRS", "Marseille Provence", "Marseille"),
    a("BOD", "Bordeaux Mérignac", "Bordeaux"),
    a("TLS", "Toulouse Blagnac", "Toulouse"),
    a("SXB", "Strasbourg", "Strasbourg"),
    a("GVA", "Geneva (for Chamonix and Annecy)", "Chamonix"),
  ],
  ES: [
    a("MAD", "Madrid Barajas", "Madrid"),
    a("BCN", "Barcelona El Prat", "Barcelona"),
    a("SVQ", "Seville San Pablo", "Seville"),
    a("AGP", "Málaga Costa del Sol", "Málaga"),
    a("VLC", "Valencia", "Valencia"),
    a("BIO", "Bilbao", "Bilbao"),
    a("GRX", "Granada", "Granada"),
    a("PMI", "Palma de Mallorca", "Palma"),
    a("IBZ", "Ibiza", "Ibiza"),
    a("TFS", "Tenerife South", "Tenerife"),
    a("SCQ", "Santiago de Compostela", "Santiago de Compostela"),
  ],
  PT: [
    a("LIS", "Lisbon Humberto Delgado", "Lisbon"),
    a("OPO", "Porto Francisco Sá Carneiro", "Porto"),
    a("FAO", "Faro", "Faro"),
    a("FNC", "Madeira Funchal", "Funchal"),
    a("PDL", "Ponta Delgada (Azores)", "Ponta Delgada"),
  ],
  GR: [
    a("ATH", "Athens Eleftherios Venizelos", "Athens"),
    a("SKG", "Thessaloniki Makedonia", "Thessaloniki"),
    a("HER", "Heraklion (Crete)", "Heraklion"),
    a("CHQ", "Chania (Crete)", "Chania"),
    a("JTR", "Santorini", "Santorini"),
    a("JMK", "Mykonos", "Mykonos"),
    a("RHO", "Rhodes", "Rhodes"),
    a("CFU", "Corfu", "Corfu"),
    a("ZTH", "Zakynthos", "Zakynthos"),
    a("EFL", "Kefalonia", "Kefalonia"),
  ],
  TR: [
    a("IST", "Istanbul Airport", "Istanbul"),
    a("SAW", "Istanbul Sabiha Gökçen", "Istanbul"),
    a("AYT", "Antalya", "Antalya"),
    a("ADB", "Izmir Adnan Menderes", "Izmir"),
    a("BJV", "Bodrum Milas", "Bodrum"),
    a("DLM", "Dalaman (for Fethiye)", "Fethiye"),
    a("NAV", "Nevşehir Kapadokya", "Göreme"),
    a("ASR", "Kayseri (for Cappadocia)", "Göreme"),
  ],
  JP: [
    a("NRT", "Tokyo Narita", "Tokyo"),
    a("HND", "Tokyo Haneda", "Tokyo"),
    a("KIX", "Osaka Kansai", "Osaka"),
    a("ITM", "Osaka Itami", "Osaka"),
    a("NGO", "Nagoya Chubu Centrair", "Takayama"),
    a("FUK", "Fukuoka", "Fukuoka"),
    a("CTS", "Sapporo New Chitose", "Sapporo"),
    a("OKA", "Okinawa Naha", "Naha"),
    a("HIJ", "Hiroshima", "Hiroshima"),
  ],
  TH: [
    a("BKK", "Bangkok Suvarnabhumi", "Bangkok"),
    a("DMK", "Bangkok Don Mueang", "Bangkok"),
    a("HKT", "Phuket", "Phuket"),
    a("CNX", "Chiang Mai", "Chiang Mai"),
    a("USM", "Koh Samui", "Koh Samui"),
    a("KBV", "Krabi", "Krabi"),
    a("CEI", "Chiang Rai", "Chiang Rai"),
  ],
  MX: [
    a("MEX", "Mexico City Benito Juárez", "Mexico City"),
    a("NLU", "Mexico City Felipe Ángeles", "Mexico City"),
    a("CUN", "Cancún (for Tulum and Playa del Carmen)", "Playa del Carmen"),
    a("TQO", "Tulum", "Tulum"),
    a("MID", "Mérida", "Mérida"),
    a("OAX", "Oaxaca", "Oaxaca"),
    a("GDL", "Guadalajara", "Guadalajara"),
    a("PVR", "Puerto Vallarta", "Puerto Vallarta"),
    a("SJD", "Los Cabos", "Los Cabos"),
    a("BJX", "León/Bajío (for Guanajuato and San Miguel)", "Guanajuato"),
    a("CZM", "Cozumel", "Cozumel"),
  ],
  BR: [
    a("GIG", "Rio de Janeiro Galeão", "Rio de Janeiro"),
    a("SDU", "Rio de Janeiro Santos Dumont", "Rio de Janeiro"),
    a("GRU", "São Paulo Guarulhos", "São Paulo"),
    a("CGH", "São Paulo Congonhas", "São Paulo"),
    a("SSA", "Salvador", "Salvador"),
    a("REC", "Recife", "Recife"),
    a("FOR", "Fortaleza (for Jericoacoara)", "Jericoacoara"),
    a("NAT", "Natal", "Natal"),
    a("MCZ", "Maceió", "Maceió"),
    a("MAO", "Manaus", "Manaus"),
    a("IGU", "Foz do Iguaçu", "Foz do Iguaçu"),
    a("FLN", "Florianópolis", "Florianópolis"),
    a("BSB", "Brasília", "Brasília"),
    a("CNF", "Belo Horizonte Confins", "Belo Horizonte"),
  ],
};

/** Airports for the trip's countries, in trip order. */
export function airportsFor(
  countryCodes: string[],
): { country: string; airports: Airport[] }[] {
  return countryCodes
    .map((c) => c.toUpperCase())
    .filter((c) => ARRIVAL_AIRPORTS[c])
    .map((country) => ({ country, airports: ARRIVAL_AIRPORTS[country] }));
}

export function findAirport(
  code: string,
): (Airport & { country: string }) | undefined {
  for (const [country, list] of Object.entries(ARRIVAL_AIRPORTS)) {
    const hit = list.find((x) => x.code === code);
    if (hit) return { ...hit, country };
  }
  return undefined;
}
