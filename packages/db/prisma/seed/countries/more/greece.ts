import type { MoreSeed } from "./types";

/** Greece, second pass: deeper Athens, Santorini, Crete; plus Naxos, Paros, Milos, Rhodes, Corfu, Thessaloniki. */
export const greeceMore: MoreSeed = {
  experiences: [
    // Athens
    { category: "cultural", name: "Ancient Agora & Temple of Hephaestus", city: "Athens", lat: 37.9755, lng: 23.7220, cost: 20, hours: 2, pop: 8.5, desc: "The marketplace of Socrates and the best-preserved Doric temple." },
    { category: "cultural", name: "National Archaeological Museum of Athens", city: "Athens", lat: 37.9890, lng: 23.7320, cost: 12, hours: 2.5, pop: 8.5, desc: "The Mask of Agamemnon and the Antikythera mechanism." },
    { category: "photography", name: "Lycabettus Hill Sunset", city: "Athens", lat: 37.9819, lng: 23.7433, cost: 0, hours: 1.5, pop: 8.6, desc: "The whole city and the lit Acropolis from Athens' highest point." },
    { category: "food", name: "Psyrri Taverna Dinner", city: "Athens", lat: 37.9780, lng: 23.7230, cost: 30, hours: 2, pop: 8.3, desc: "Mezze, grilled octopus and live rebetiko music." },
    { category: "nightlife", name: "Rooftop Bars with Acropolis Views", city: "Athens", lat: 37.9760, lng: 23.7270, cost: 35, hours: 2.5, pop: 8.3, desc: "Cocktails facing the floodlit Parthenon in Monastiraki." },
    { category: "scenic", name: "Cape Sounion Temple of Poseidon", city: "Athens", lat: 37.6500, lng: 24.0245, cost: 15, hours: 4, pop: 8.6, desc: "A marble temple on a sea cliff, famous at sunset." },
    { category: "city", name: "Anafiotika & Plaka Lanes", city: "Athens", lat: 37.9725, lng: 23.7290, cost: 0, hours: 1.5, pop: 8.2, desc: "A Cycladic island village hidden under the Acropolis." },
    // Santorini
    { category: "hike", name: "Fira to Oia Caldera Walk", city: "Santorini", lat: 36.4300, lng: 25.4200, cost: 0, hours: 4, pop: 8.7, desc: "Ten kilometres along the crater rim, through Imerovigli." },
    { category: "food", name: "Santorini Winery Tasting", city: "Santorini", lat: 36.3700, lng: 25.4500, cost: 45, hours: 3, pop: 8.4, desc: "Assyrtiko from basket-shaped vines grown in volcanic soil." },
    { category: "cultural", name: "Akrotiri Bronze Age City", city: "Santorini", lat: 36.3517, lng: 25.4033, cost: 12, hours: 2, pop: 8.1, desc: "A Minoan town buried by the eruption, the 'Greek Pompeii'." },
    { category: "beach", name: "Red Beach & Perissa Black Sand", city: "Santorini", lat: 36.3480, lng: 25.3940, cost: 5, hours: 4, pop: 8.0, desc: "Volcanic red cliffs and long dark-sand beaches." },
    // Crete
    { category: "city", name: "Chania Venetian Harbour", city: "Chania", lat: 35.5175, lng: 24.0175, cost: 0, hours: 2.5, pop: 8.8, desc: "A lighthouse, mosque domes and pastel facades on the water." },
    { category: "beach", name: "Balos Lagoon", city: "Chania", lat: 35.5800, lng: 23.5900, cost: 35, hours: 7, pop: 9.0, desc: "Shallow turquoise lagoon and pink sand, by boat or dirt road." },
    { category: "beach", name: "Elafonissi Pink Sand", city: "Chania", lat: 35.2715, lng: 23.5410, cost: 10, hours: 6, pop: 8.7, desc: "A pink-tinged beach and wadeable islet in the far southwest." },
    { category: "city", name: "Rethymno Old Town", city: "Chania", lat: 35.3690, lng: 24.4740, cost: 5, hours: 3, pop: 8.1, desc: "Venetian fortress and Ottoman lanes, an hour east." },
    { category: "cultural", name: "Heraklion Archaeological Museum", city: "Heraklion", lat: 35.3390, lng: 25.1370, cost: 12, hours: 2, pop: 8.4, desc: "The frescoes and treasures of Minoan Crete." },
    // Mykonos and the Cyclades
    { category: "cultural", name: "Delos Island Ruins", city: "Mykonos", lat: 37.3960, lng: 25.2680, cost: 45, hours: 5, pop: 8.6, desc: "Apollo's sacred island, an entire ancient city, by boat from Mykonos." },
    { category: "photography", name: "Little Venice Sunset", city: "Mykonos", lat: 37.4460, lng: 25.3260, cost: 20, hours: 2, pop: 8.6, desc: "Waves under balconies, with the windmills behind." },
    { category: "beach", name: "Naxos Plaka & Agios Prokopios", city: "Naxos", lat: 37.0650, lng: 25.3600, cost: 5, hours: 5, pop: 8.5, desc: "Long sandy beaches, the best in the Cyclades." },
    { category: "cultural", name: "Portara & Naxos Old Town", city: "Naxos", lat: 37.1110, lng: 25.3720, cost: 0, hours: 2.5, pop: 8.3, desc: "A giant marble doorway to nowhere and a Venetian castle quarter." },
    { category: "scenic", name: "Naxos Mountain Villages", city: "Naxos", lat: 37.0710, lng: 25.4900, cost: 20, hours: 5, pop: 8.0, desc: "Marble-paved Apiranthos and Halki's kitron distillery." },
    { category: "city", name: "Naoussa Harbour", city: "Paros", lat: 37.1240, lng: 25.2380, cost: 30, hours: 3, pop: 8.3, desc: "Fishing boats, octopus drying in the sun and harbour bars." },
    { category: "beach", name: "Kolymbithres Granite Beach", city: "Paros", lat: 37.1280, lng: 25.2210, cost: 0, hours: 3, pop: 8.1, desc: "Smooth granite boulders form little coves." },
    { category: "swimming", name: "Sarakiniko Moonscape", city: "Milos", lat: 36.7590, lng: 24.4340, cost: 0, hours: 3, pop: 8.8, desc: "Swim among white volcanic rock that looks like the moon." },
    { category: "swimming", name: "Kleftiko Sea Caves Boat", city: "Milos", lat: 36.6370, lng: 24.3620, cost: 60, hours: 7, pop: 8.9, desc: "Sail to pirate coves and rock arches only reachable by boat." },
    { category: "photography", name: "Plaka Castle Sunset", city: "Milos", lat: 36.7440, lng: 24.4270, cost: 0, hours: 1.5, pop: 8.4, desc: "The best sunset spot on Milos, from the castle ruins." },
    // Rhodes, Corfu, north
    { category: "cultural", name: "Rhodes Medieval Old Town", city: "Rhodes", lat: 36.4440, lng: 28.2250, cost: 12, hours: 3, pop: 8.8, desc: "The Knights' Grand Master's Palace inside Europe's oldest inhabited medieval town." },
    { category: "city", name: "Lindos Acropolis & Beach", city: "Rhodes", lat: 36.0910, lng: 28.0880, cost: 15, hours: 5, pop: 8.6, desc: "A clifftop acropolis over a whitewashed village and bay." },
    { category: "city", name: "Corfu Old Town", city: "Corfu", lat: 39.6243, lng: 19.9217, cost: 5, hours: 3, pop: 8.5, desc: "Venetian forts, Parisian arcades and cricket on the Spianada." },
    { category: "beach", name: "Paleokastritsa Coves", city: "Corfu", lat: 39.6720, lng: 19.7070, cost: 15, hours: 5, pop: 8.4, desc: "Green headlands, a monastery and boat trips to sea caves." },
    { category: "food", name: "Thessaloniki Food Walk", city: "Thessaloniki", lat: 40.6380, lng: 22.9400, cost: 35, hours: 3, pop: 8.4, desc: "Bougatsa, Modiano market and the country's food capital." },
    { category: "cultural", name: "White Tower & Byzantine Churches", city: "Thessaloniki", lat: 40.6264, lng: 22.9484, cost: 8, hours: 3, pop: 8.1, desc: "The seafront tower and UNESCO churches with gold mosaics." },
    { category: "hike", name: "Meteora Monastery Trails", city: "Kalambaka", lat: 39.7180, lng: 21.6300, cost: 5, hours: 4, pop: 8.5, desc: "Old monks' paths up to the cliff-top monasteries." },
    { category: "cultural", name: "Epidaurus Ancient Theatre", city: "Nafplio", lat: 37.5960, lng: 23.0790, cost: 12, hours: 3, pop: 8.5, desc: "The acoustically perfect theatre, still used for summer drama." },
    { category: "cultural", name: "Mycenae", city: "Nafplio", lat: 37.7308, lng: 22.7562, cost: 12, hours: 3, pop: 8.3, desc: "The Lion Gate and tombs of Agamemnon's kingdom." },
  ],
  details: {
    "Delos Island Ruins": { booking: { aheadDays: 2, notes: "Boats from Mykonos run mornings only; closed Mondays in some seasons." } },
    "Kleftiko Sea Caves Boat": { booking: { aheadDays: 3, notes: "Sailing trips fill in July and August." } },
    "Balos Lagoon": { booking: { aheadDays: 2, notes: "Boats leave from Kissamos; the road needs a 4x4-friendly car." } },
    "Little Venice Sunset": { addTags: ["romantic", "photogenic"] },
    "Lycabettus Hill Sunset": { addTags: ["romantic", "photogenic"] },
    "Sarakiniko Moonscape": { addTags: ["photogenic"] },
  },
};
