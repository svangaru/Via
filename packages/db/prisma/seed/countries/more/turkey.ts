import type { MoreSeed } from "./types";

/** Türkiye, second pass: deeper Istanbul, Cappadocia, the coast; plus Kaş, Bodrum, Izmir, Ürgüp. */
export const turkeyMore: MoreSeed = {
  experiences: [
    // Istanbul
    { category: "cultural", name: "Basilica Cistern", city: "Istanbul", lat: 41.0084, lng: 28.9779, cost: 30, hours: 1, pop: 9.0, desc: "A forest of Byzantine columns underground, with Medusa heads." },
    { category: "cultural", name: "Süleymaniye Mosque", city: "Istanbul", lat: 41.0162, lng: 28.9639, cost: 0, hours: 1.5, pop: 8.8, desc: "Sinan's masterpiece above the Golden Horn." },
    { category: "food", name: "Spice Bazaar & Eminönü Fish Sandwich", city: "Istanbul", lat: 41.0166, lng: 28.9706, cost: 15, hours: 2, pop: 8.5, desc: "Turkish delight and saffron, then balık ekmek off the boats." },
    { category: "city", name: "Galata Tower & Karaköy", city: "Istanbul", lat: 41.0256, lng: 28.9742, cost: 30, hours: 2.5, pop: 8.5, desc: "A medieval tower view, then the cafés and galleries below." },
    { category: "city", name: "Balat & Fener Colourful Streets", city: "Istanbul", lat: 41.0300, lng: 28.9480, cost: 0, hours: 2.5, pop: 8.3, desc: "Painted houses, antique shops and the Greek Patriarchate." },
    { category: "food", name: "Kadıköy Market & Meyhane Dinner", city: "Istanbul", lat: 40.9900, lng: 29.0250, cost: 40, hours: 3.5, pop: 8.5, desc: "Ferry to the Asian side for the food market, then a raki-fuelled meyhane." },
    { category: "cultural", name: "Dolmabahçe Palace", city: "Istanbul", lat: 41.0392, lng: 29.0003, cost: 35, hours: 2, pop: 8.3, desc: "The Ottomans' European-style palace on the Bosphorus." },
    { category: "cultural", name: "Chora Church Mosaics", city: "Istanbul", lat: 41.0312, lng: 28.9389, cost: 20, hours: 1.5, pop: 8.2, desc: "Some of the finest Byzantine mosaics and frescoes anywhere." },
    { category: "music", name: "Whirling Dervish Ceremony", city: "Istanbul", lat: 41.0280, lng: 28.9760, cost: 30, hours: 1, pop: 8.1, desc: "The Sufi sema ceremony in a historic lodge." },
    { category: "scenic", name: "Princes' Islands", city: "Istanbul", lat: 40.8730, lng: 29.1290, cost: 10, hours: 6, pop: 8.0, desc: "Car-free islands with wooden mansions, by ferry." },
    // Cappadocia
    { category: "hike", name: "Rose & Red Valley Sunset Hike", city: "Göreme", lat: 38.6550, lng: 34.8570, cost: 0, hours: 3, pop: 8.7, desc: "Through pink rock valleys and cave churches to a sunset viewpoint." },
    { category: "cultural", name: "Derinkuyu Underground City", city: "Göreme", lat: 38.3740, lng: 34.7350, cost: 15, hours: 2.5, pop: 8.5, desc: "Eight levels of tunnels where thousands once hid." },
    { category: "food", name: "Pottery Kebab Dinner", city: "Göreme", lat: 38.6430, lng: 34.8290, cost: 25, hours: 2, pop: 8.0, desc: "Stew slow-cooked in a sealed clay pot, cracked open at the table." },
    { category: "adventure", name: "Cappadocia ATV at Sunset", city: "Göreme", lat: 38.6400, lng: 34.8400, cost: 40, hours: 2, pop: 8.1, desc: "Ride through the fairy-chimney valleys as balloons land." },
    { category: "food", name: "Ürgüp Wineries & Cave Hotels", city: "Ürgüp", lat: 38.6310, lng: 34.9120, cost: 30, hours: 3, pop: 8.0, desc: "Local grapes tasted in rock-cut cellars." },
    { category: "hike", name: "Ihlara Valley Walk", city: "Ürgüp", lat: 38.2490, lng: 34.2950, cost: 10, hours: 4, pop: 8.2, desc: "A river canyon lined with frescoed cave churches." },
    // Aegean
    { category: "cultural", name: "House of the Virgin Mary & Şirince", city: "Selçuk", lat: 37.9120, lng: 27.3360, cost: 15, hours: 4, pop: 8.0, desc: "A pilgrimage chapel and a hill village famous for fruit wine." },
    { category: "cultural", name: "Hierapolis & Cleopatra's Pool", city: "Pamukkale", lat: 37.9250, lng: 29.1250, cost: 40, hours: 3, pop: 8.6, desc: "Swim among sunken Roman columns above the white terraces." },
    { category: "city", name: "Izmir Kemeraltı Bazaar & Kordon", city: "Izmir", lat: 38.4190, lng: 27.1300, cost: 15, hours: 3, pop: 8.0, desc: "An old bazaar and a seafront promenade at sunset." },
    { category: "cultural", name: "Bodrum Castle & Marina", city: "Bodrum", lat: 37.0320, lng: 27.4290, cost: 15, hours: 3, pop: 8.3, desc: "A Crusader castle with an underwater archaeology museum." },
    { category: "swimming", name: "Bodrum Peninsula Gulet Day", city: "Bodrum", lat: 37.0300, lng: 27.4200, cost: 40, hours: 7, pop: 8.4, desc: "A wooden gulet hopping coves with swim stops and lunch." },
    { category: "nightlife", name: "Bodrum Bars & Beach Clubs", city: "Bodrum", lat: 37.0350, lng: 27.4360, cost: 45, hours: 4, pop: 8.0, desc: "Bar Street and beach clubs, the Aegean's party town." },
    // Lycian coast
    { category: "hike", name: "Lycian Way Coastal Section", city: "Fethiye", lat: 36.5380, lng: 29.1250, cost: 0, hours: 5, pop: 8.5, desc: "A stretch of Turkey's long-distance trail above Butterfly Valley." },
    { category: "adventure", name: "Ölüdeniz Paragliding", city: "Fethiye", lat: 36.5500, lng: 29.1300, cost: 90, hours: 2, pop: 8.8, desc: "Launch from Babadağ at 1,900 m and land on the lagoon beach." },
    { category: "swimming", name: "Fethiye 12 Islands Boat", city: "Fethiye", lat: 36.6200, lng: 29.1000, cost: 30, hours: 7, pop: 8.1, desc: "A day of coves, swim stops and lunch on deck." },
    { category: "swimming", name: "Kaputaş Beach", city: "Kaş", lat: 36.2290, lng: 29.4490, cost: 0, hours: 3, pop: 8.6, desc: "A turquoise cove at the foot of a gorge." },
    { category: "swimming", name: "Kekova Sunken City Kayak", city: "Kaş", lat: 36.1880, lng: 29.8600, cost: 45, hours: 6, pop: 8.6, desc: "Paddle over Lycian ruins submerged by an earthquake." },
    { category: "city", name: "Kaş Harbour Evenings", city: "Kaş", lat: 36.2010, lng: 29.6380, cost: 30, hours: 2.5, pop: 8.2, desc: "Bougainvillea lanes, seafood mezze and a relaxed harbour." },
    { category: "cultural", name: "Aspendos & Perge", city: "Antalya", lat: 36.9390, lng: 31.1720, cost: 25, hours: 5, pop: 8.3, desc: "Perhaps the best-preserved Roman theatre in the world." },
    { category: "scenic", name: "Düden Waterfalls", city: "Antalya", lat: 36.8570, lng: 30.7820, cost: 3, hours: 2, pop: 8.0, desc: "A river crashing off cliffs straight into the sea." },
    // Southeast
    { category: "cultural", name: "Zeugma Mosaic Museum", city: "Gaziantep", lat: 37.0760, lng: 37.3830, cost: 10, hours: 2, pop: 8.4, desc: "The Gypsy Girl and floors of Roman mosaics." },
    { category: "food", name: "Gaziantep Breakfast & Coppersmiths", city: "Gaziantep", lat: 37.0640, lng: 37.3810, cost: 15, hours: 3, pop: 8.1, desc: "Katmer pastry, the copper bazaar and the citadel." },
  ],
  details: {
    "Basilica Cistern": { booking: { aheadDays: 1, notes: "Queues are long midday; go at opening." } },
    "Ölüdeniz Paragliding": { booking: { aheadDays: 2, notes: "Tandem flights with licensed operators; weather dependent." } },
    "Whirling Dervish Ceremony": { booking: { aheadDays: 3, notes: "Seats are limited; a ceremony, not a show." } },
    "Rose & Red Valley Sunset Hike": { addTags: ["photogenic", "romantic"] },
    "Chora Church Mosaics": { addTags: ["hidden-gem"] },
  },
};
