import type { Effort, GroupFit, Setting, TagSlug, TimeOfDay } from "./enrich";

/**
 * Hand-written details per experience, keyed by the seed's experience name.
 * Anything left out falls back to the defaults in ./enrich.ts.
 *
 * Booking links point at official sites only. Book-ahead days are guidance for
 * peak season; the trip view turns them into a "book by" date. Re-check these
 * before relying on them: `lastVerified` stays empty until someone has.
 * `wheelchairAccessible` is only set where we're confident; otherwise unknown.
 */
export interface ExperienceDetails {
  booking?: { aheadDays: number; url?: string; notes: string };
  addTags?: TagSlug[];
  removeTags?: TagSlug[];
  wheelchairAccessible?: boolean;
  kidFriendly?: boolean;
  dietaryOptions?: string[];
  bestMonths?: number[];
  bestTimeOfDay?: TimeOfDay[];
  effort?: Effort;
  setting?: Setting;
  groupFit?: GroupFit[];
}

export const DETAILS: Record<string, ExperienceDetails> = {
  // ── Italy (deepest coverage) ────────────────────────────────────────────
  "The Last Supper": {
    booking: {
      aheadDays: 60,
      url: "https://cenacolovinciano.org/en/",
      notes:
        "Timed 15-minute visits in small groups. Tickets are released in batches about three months ahead and sell out within hours. Guided tours sometimes have spares.",
    },
    addTags: ["iconic"],
    bestTimeOfDay: ["morning", "afternoon"],
  },
  "Galleria Borghese": {
    booking: {
      aheadDays: 14,
      url: "https://galleriaborghese.beniculturali.it/en/",
      notes: "Entry by reservation only, in two-hour slots. Bags must be checked. Arrive 30 minutes early.",
    },
    addTags: ["hidden-gem"],
  },
  "Vatican Museums & Sistine Chapel": {
    booking: {
      aheadDays: 21,
      url: "https://tickets.museivaticani.va/",
      notes:
        "Timed entry skips a queue that can run two hours in summer. Closed most Sundays. Shoulders and knees covered for the Sistine Chapel.",
    },
    addTags: ["iconic"],
    wheelchairAccessible: true,
  },
  "Colosseum & Roman Forum": {
    booking: {
      aheadDays: 30,
      url: "https://ticketing.colosseo.it/en/",
      notes:
        "Underground and arena-floor tickets are limited and release about 30 days ahead. All entries are timed and named: bring ID matching the ticket.",
    },
    addTags: ["iconic"],
  },
  "Uffizi Gallery": {
    booking: {
      aheadDays: 7,
      url: "https://www.uffizi.it/en/tickets",
      notes: "Timed entry. Book online to skip the ticket line from April to October. Closed Mondays.",
    },
    addTags: ["iconic"],
    wheelchairAccessible: true,
  },
  "Opera at Arena di Verona": {
    booking: {
      aheadDays: 14,
      url: "https://www.arena.it/en/",
      notes: "Unnumbered stone-step seats are cheapest and go first. Bring a cushion. Performances can pause for rain.",
    },
    addTags: ["romantic", "iconic"],
  },
  "Teatro San Carlo Performance": {
    booking: {
      aheadDays: 14,
      url: "https://www.teatrosancarlo.it/en/",
      notes: "Season runs roughly October to June. Dress smart-casual.",
    },
    addTags: ["romantic"],
  },
  "Pompeii with Archaeologist": {
    booking: { aheadDays: 7, notes: "Book the guided tour ahead. Site tickets are timed in peak season. Little shade: bring water." },
    addTags: ["iconic"],
  },
  "Truffle Hunting in Alba": {
    booking: { aheadDays: 7, notes: "Small-group hunts with a trifolau. White-truffle season is October to December." },
    addTags: ["local-favorite", "hidden-gem"],
    bestMonths: [10, 11, 12],
    bestTimeOfDay: ["morning"],
  },
  "Fresh Pasta Workshop": {
    booking: { aheadDays: 7, notes: "Classes are small and fill up. Tell the host about dietary needs when booking." },
    addTags: ["local-favorite"],
    dietaryOptions: ["Vegetarian"],
    kidFriendly: true,
  },
  "Chianti Wine Estate Tasting": {
    booking: { aheadDays: 3, notes: "Family estates take tastings by appointment. Plan a driver or a tour." },
    addTags: ["romantic", "photogenic"],
    bestMonths: [4, 5, 6, 9, 10],
  },
  "Trastevere Food Tour": {
    booking: { aheadDays: 3, notes: "Evening tours sell out on weekends." },
    addTags: ["local-favorite"],
    bestTimeOfDay: ["evening"],
  },
  "Naples Pizza Pilgrimage": {
    addTags: ["local-favorite", "iconic"],
    dietaryOptions: ["Vegetarian"],
    kidFriendly: true,
  },
  "Palermo Street Food Crawl": {
    addTags: ["local-favorite", "hidden-gem"],
    dietaryOptions: ["Vegetarian"],
    bestTimeOfDay: ["morning", "afternoon"],
  },
  "Cinque Terre Coastal Trail": {
    addTags: ["photogenic", "iconic"],
    wheelchairAccessible: false,
    bestMonths: [4, 5, 6, 9, 10],
  },
  "Tre Cime di Lavaredo Loop": {
    addTags: ["photogenic", "iconic"],
    wheelchairAccessible: false,
    bestMonths: [6, 7, 8, 9],
  },
  "Path of the Gods": {
    addTags: ["photogenic", "romantic"],
    wheelchairAccessible: false,
    bestMonths: [4, 5, 6, 9, 10],
  },
  "Saturnia Hot Springs": {
    addTags: ["hidden-gem", "romantic", "photogenic"],
    bestTimeOfDay: ["morning", "evening"],
  },
  "Lake Como Villa Circuit": {
    addTags: ["romantic", "photogenic"],
    bestMonths: [4, 5, 6, 7, 8, 9, 10],
  },
  "Venice: San Marco & Gondola": {
    addTags: ["romantic", "iconic", "photogenic"],
    bestTimeOfDay: ["morning", "evening"],
  },
  "Umbria Jazz Evening": {
    addTags: ["local-favorite"],
    bestMonths: [7],
  },
  "Positano Beach Day": {
    addTags: ["photogenic", "romantic"],
  },
  "Capri Blue Grotto Swim": {
    addTags: ["iconic", "photogenic"],
    booking: { aheadDays: 2, notes: "Boat tours leave from Marina Grande. The grotto closes in rough seas, so go early in the day." },
  },
  "San Vito Lo Capo": {
    addTags: ["hidden-gem"],
  },
  "Navigli Aperitivo Crawl": {
    addTags: ["local-favorite"],
  },
  "Val d'Orcia at Dawn": {
    addTags: ["romantic", "hidden-gem"],
    bestMonths: [4, 5, 6, 9, 10],
  },
  "Tuscan Thermal Spa": {
    addTags: ["romantic"],
    booking: { aheadDays: 2, notes: "Day passes and treatments are limited at weekends." },
  },

  // ── Spain ───────────────────────────────────────────────────────────────
  "Alhambra & Generalife": {
    booking: {
      aheadDays: 30,
      url: "https://tickets.alhambra-patronato.es/en/",
      notes: "The Nasrid Palaces have a fixed half-hour entry slot. Spring and summer dates sell out weeks ahead. Bring the passport you booked with.",
    },
    addTags: ["iconic", "romantic"],
  },
  "Sagrada Família": {
    booking: {
      aheadDays: 14,
      url: "https://sagradafamilia.org/en/tickets",
      notes: "Timed tickets only. Tower access is limited and sells out first.",
    },
    addTags: ["iconic"],
  },
  "Park Güell": {
    booking: { aheadDays: 7, notes: "The monumental zone needs a timed ticket bought online." },
    addTags: ["photogenic"],
  },
  "Royal Alcázar of Seville": {
    booking: { aheadDays: 7, notes: "Timed entry. Book online to skip a long line in spring." },
    addTags: ["photogenic"],
  },
  "Prado Museum": {
    booking: { aheadDays: 2, url: "https://www.museodelprado.es/en", notes: "Timed tickets online. Free entry in the last two hours draws long lines." },
    wheelchairAccessible: true,
  },
  "Caminito del Rey": {
    booking: {
      aheadDays: 30,
      url: "https://www.caminitodelrey.info/en/",
      notes: "Daily visitor numbers are capped. Spring weekends sell out weeks ahead. Helmets are provided.",
    },
    wheelchairAccessible: false,
    addTags: ["photogenic"],
  },
  "Mosque-Cathedral of Córdoba": {
    booking: { aheadDays: 2, notes: "Early-morning slots are quietest." },
    addTags: ["iconic"],
  },
  "La Boqueria & Tapas Crawl": { dietaryOptions: ["Vegetarian"] },

  // ── France ──────────────────────────────────────────────────────────────
  "Louvre Highlights Tour": {
    booking: { aheadDays: 14, url: "https://www.louvre.fr/en/visit", notes: "A timed reservation is required for every visitor. Closed Tuesdays." },
    wheelchairAccessible: true,
  },
  "Eiffel Tower Summit": {
    booking: { aheadDays: 30, url: "https://www.toureiffel.paris/en", notes: "Summit lift tickets release about 60 days ahead and sell out in summer." },
    addTags: ["romantic"],
  },
  "Palace of Versailles": {
    booking: { aheadDays: 14, url: "https://en.chateauversailles.fr/", notes: "Timed palace entry. Closed Mondays. Gardens charge extra on fountain-show days." },
  },
  "Champagne Cellar Tasting": {
    booking: { aheadDays: 7, notes: "Houses run cellar tours by appointment." },
  },

  // ── Portugal ────────────────────────────────────────────────────────────
  "Pena Palace & Sintra": {
    booking: { aheadDays: 7, url: "https://www.parquesdesintra.pt/en/", notes: "Palace entry is timed. The first slot beats the tour buses." },
    addTags: ["photogenic"],
  },
  "Porto Ribeira & Livraria Lello": {
    booking: { aheadDays: 3, url: "https://www.livrarialello.pt/en", notes: "The bookshop needs a timed ticket bought online." },
  },
  "Port Wine Cellar Tasting": { addTags: ["romantic"] },
  "Bairro Alto & Fado": {
    booking: { aheadDays: 2, notes: "Fado houses are small. Reserve dinner seats." },
    addTags: ["romantic", "local-favorite"],
  },

  // ── Greece ──────────────────────────────────────────────────────────────
  "Acropolis & Parthenon": {
    booking: { aheadDays: 7, url: "https://hhticket.gr/", notes: "Entry is by timed slot. Go at opening to beat the heat and the cruise groups." },
    addTags: ["iconic"],
  },
  "Acropolis Museum": { wheelchairAccessible: true },
  "Knossos Palace": { booking: { aheadDays: 3, notes: "Timed e-tickets in summer. Little shade." } },
  "Samaria Gorge": { wheelchairAccessible: false, bestMonths: [5, 6, 7, 8, 9, 10] },
  "Oia Sunset": { addTags: ["romantic", "iconic"] },
  "Cretan Cooking & Raki": { dietaryOptions: ["Vegetarian"] },

  // ── Türkiye ─────────────────────────────────────────────────────────────
  "Cappadocia Balloon Sunrise": {
    booking: { aheadDays: 30, notes: "Flights sell out in season and are cancelled in wind. Plan a spare morning." },
    addTags: ["romantic", "iconic", "photogenic"],
    kidFriendly: false,
  },
  "Topkapı Palace": { booking: { aheadDays: 2, notes: "Buy online to skip the ticket line. The Harem is extra. Closed Tuesdays." } },
  "Gaziantep Baklava & Kebab": { dietaryOptions: ["Halal"], addTags: ["local-favorite", "hidden-gem"] },
  "Grand Bazaar & Street Food": { dietaryOptions: ["Halal"] },
  "Saklıkent Gorge": { wheelchairAccessible: false },

  // ── Japan ───────────────────────────────────────────────────────────────
  "Kaiseki Dinner": {
    booking: { aheadDays: 14, notes: "Most kaiseki restaurants need a reservation, often through the hotel. Share dietary needs in advance." },
    addTags: ["romantic"],
  },
  "Niseko Powder Day": { bestMonths: [12, 1, 2, 3] },
  "Fushimi Inari Shrine": { bestTimeOfDay: ["morning"], addTags: ["photogenic"] },
  "Arashiyama Bamboo Grove": { bestTimeOfDay: ["morning"] },
  "Hiroshima Peace Memorial": { wheelchairAccessible: true },

  // ── Thailand ────────────────────────────────────────────────────────────
  "Ethical Elephant Sanctuary": {
    booking: { aheadDays: 14, notes: "Ethical sanctuaries cap daily visitors. Choose one with no riding or shows." },
  },
  "Thai Cooking Class": {
    booking: { aheadDays: 3, notes: "Most classes include a market visit. Vegetarian versions on request." },
    dietaryOptions: ["Vegetarian", "Vegan"],
    addTags: ["local-favorite"],
    kidFriendly: true,
  },
  "Phi Phi Islands & Maya Bay": {
    booking: { aheadDays: 3, notes: "Maya Bay closes for a few months each year (usually around August–September) to recover." },
  },
  "Grand Palace & Wat Phra Kaew": { addTags: ["iconic"] },

  // ── Brazil ──────────────────────────────────────────────────────────────
  "Christ the Redeemer": {
    booking: { aheadDays: 3, notes: "Cog-train slots up Corcovado sell out on clear days in high season. Book a timed ticket ahead and go early." },
    bestTimeOfDay: ["morning"],
    addTags: ["iconic"],
  },
  "Sugarloaf Mountain Cable Car": { bestTimeOfDay: ["evening"], addTags: ["romantic"] },
  "Iguaçu Falls": { bestTimeOfDay: ["morning"], addTags: ["iconic", "photogenic"] },
  "Samba Night in Lapa": { addTags: ["local-favorite"] },
  "Bahian Food & Acarajé": { addTags: ["local-favorite"] },
  "Pelourinho Old Town": { addTags: ["photogenic"] },
  "Lençóis Maranhenses Lagoons": { bestMonths: [6, 7, 8, 9], addTags: ["photogenic", "hidden-gem"] },
  "Pantanal Wildlife Safari": {
    booking: { aheadDays: 30, notes: "Lodges along the Transpantaneira fill up in the July–October dry season, the best time for jaguars." },
    bestMonths: [7, 8, 9, 10],
  },
  "Amazon Lodge & Meeting of the Waters": {
    booking: { aheadDays: 21, notes: "Book jungle lodges ahead. Most include boat transfers from Manaus." },
  },
  "Fernando de Noronha Snorkel": {
    booking: { aheadDays: 60, notes: "Visitor numbers are capped. Pay the daily island tax (TPA) and the national park fee, and book flights and stays months ahead." },
    bestMonths: [9, 10, 11, 12, 1, 2],
    addTags: ["hidden-gem"],
  },
  "Chapada Diamantina Waterfall Hike": { effort: "strenuous", addTags: ["hidden-gem"] },

  // ── Mexico ──────────────────────────────────────────────────────────────
  "Frida Kahlo Casa Azul": {
    booking: { aheadDays: 14, url: "https://www.museofridakahlo.org.mx/", notes: "Timed tickets only, sold online. There is no ticket office." },
  },
  "Copper Canyon Rail": {
    booking: { aheadDays: 14, notes: "First-class seats on the Chepe Express sell out in high season." },
    addTags: ["photogenic", "hidden-gem"],
  },
  "Chichén Itzá": { bestTimeOfDay: ["morning"], addTags: ["iconic"] },
  "Mercado & Taco Crawl": { addTags: ["local-favorite"] },
};

/**
 * New experiences added in Phase 2: the hard-to-book places, seeded first so
 * booking guidance covers them. Appended to the matching country's seed.
 */
export const EXTRA_EXPERIENCES: Record<string, import("./types").ExperienceSeed[]> = {
  IT: [
    {
      category: "cultural",
      name: "The Last Supper",
      city: "Milan",
      lat: 45.466,
      lng: 9.171,
      cost: 15,
      hours: 1,
      pop: 9.4,
      desc: "Leonardo's mural in the refectory of Santa Maria delle Grazie, seen in a short timed visit.",
    },
    {
      category: "cultural",
      name: "Galleria Borghese",
      city: "Rome",
      lat: 41.914,
      lng: 12.492,
      cost: 22,
      hours: 2,
      pop: 9.2,
      desc: "Bernini's marble sculptures and Caravaggio's paintings in a villa inside the Borghese gardens.",
    },
    {
      category: "cultural",
      name: "Vatican Museums & Sistine Chapel",
      city: "Rome",
      lat: 41.906,
      lng: 12.454,
      cost: 30,
      hours: 4,
      pop: 9.6,
      desc: "Raphael's Rooms, the map gallery and Michelangelo's Sistine ceiling.",
    },
  ],
};
