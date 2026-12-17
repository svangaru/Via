import type { MoreSeed } from "./types";

/** Japan, second pass: deeper Tokyo, Kyoto, Osaka; plus Kanazawa, Takayama, Nikko, Kamakura, Fukuoka, Okinawa. */
export const japanMore: MoreSeed = {
  experiences: [
    // Tokyo
    { category: "spiritual", name: "Meiji Shrine & Harajuku", city: "Tokyo", lat: 35.6764, lng: 139.6993, cost: 0, hours: 2.5, pop: 9.0, desc: "A forest shrine, then Takeshita Street's street fashion." },
    { category: "cultural", name: "teamLab Planets", city: "Tokyo", lat: 35.6491, lng: 139.7898, cost: 30, hours: 2, pop: 8.9, desc: "Wade barefoot through immersive digital art rooms." },
    { category: "photography", name: "Shibuya Sky Observation Deck", city: "Tokyo", lat: 35.6585, lng: 139.7023, cost: 20, hours: 1.5, pop: 8.8, desc: "An open-air rooftop 230 m above the scramble crossing." },
    { category: "food", name: "Izakaya Night in Yurakucho", city: "Tokyo", lat: 35.6740, lng: 139.7620, cost: 40, hours: 2.5, pop: 8.5, desc: "Yakitori and beer under the train tracks." },
    { category: "food", name: "Sushi Counter Omakase", city: "Tokyo", lat: 35.6710, lng: 139.7650, cost: 120, hours: 2, pop: 8.7, desc: "A chef-led counter dinner in Ginza." },
    { category: "city", name: "Akihabara & Retro Gaming", city: "Tokyo", lat: 35.6984, lng: 139.7731, cost: 20, hours: 3, pop: 8.2, desc: "Electronics towers, arcades and anime shops." },
    { category: "city", name: "Yanaka Old Town Walk", city: "Tokyo", lat: 35.7260, lng: 139.7680, cost: 0, hours: 2.5, pop: 8.1, desc: "Temples, wooden houses and cats in pre-war Tokyo." },
    { category: "cultural", name: "Tokyo National Museum & Ueno Park", city: "Tokyo", lat: 35.7188, lng: 139.7765, cost: 8, hours: 3, pop: 8.3, desc: "Samurai armour and Buddhist art, then the park's ponds." },
    { category: "food", name: "Ramen Crawl in Shinjuku", city: "Tokyo", lat: 35.6938, lng: 139.7034, cost: 20, hours: 2, pop: 8.4, desc: "Tonkotsu, shoyu and tsukemen from ticket-machine counters." },
    { category: "spiritual", name: "Kamakura Great Buddha", city: "Kamakura", lat: 35.3168, lng: 139.5357, cost: 3, hours: 4, pop: 8.6, desc: "A 13 m bronze Buddha, Zen temples and a seaside town." },
    { category: "cultural", name: "Nikko Toshogu Shrine", city: "Nikko", lat: 36.7581, lng: 139.5988, cost: 12, hours: 4, pop: 8.6, desc: "A lavish gilded shrine in cedar forest." },
    { category: "scenic", name: "Kegon Falls & Lake Chuzenji", city: "Nikko", lat: 36.7380, lng: 139.5020, cost: 5, hours: 3, pop: 8.3, desc: "A 97 m waterfall below a mountain lake." },
    // Kyoto
    { category: "spiritual", name: "Kiyomizu-dera & Higashiyama", city: "Kyoto", lat: 34.9949, lng: 135.7850, cost: 3, hours: 3, pop: 9.2, desc: "A wooden temple stage over the trees, then Ninenzaka's slopes." },
    { category: "city", name: "Gion at Dusk", city: "Kyoto", lat: 35.0037, lng: 135.7750, cost: 0, hours: 2, pop: 8.8, desc: "Lantern-lit teahouse streets, a chance of spotting a geiko." },
    { category: "food", name: "Nishiki Market", city: "Kyoto", lat: 35.0050, lng: 135.7650, cost: 20, hours: 2, pop: 8.5, desc: "Pickles, tofu and skewers along 'Kyoto's kitchen'." },
    { category: "cultural", name: "Tea Ceremony in a Machiya", city: "Kyoto", lat: 35.0030, lng: 135.7760, cost: 40, hours: 1.5, pop: 8.4, desc: "A matcha ceremony in a traditional townhouse." },
    { category: "spiritual", name: "Philosopher's Path & Ginkaku-ji", city: "Kyoto", lat: 35.0270, lng: 135.7950, cost: 4, hours: 2.5, pop: 8.5, desc: "A canal-side walk to the Silver Pavilion's sand garden." },
    { category: "spiritual", name: "Ryoan-ji Rock Garden", city: "Kyoto", lat: 35.0345, lng: 135.7183, cost: 4, hours: 1.5, pop: 8.2, desc: "Japan's most famous Zen rock garden." },
    // Osaka
    { category: "cultural", name: "Osaka Castle", city: "Osaka", lat: 34.6873, lng: 135.5259, cost: 6, hours: 2, pop: 8.4, desc: "A towering castle keep in a moated park." },
    { category: "city", name: "Shinsekai & Kushikatsu", city: "Osaka", lat: 34.6525, lng: 135.5063, cost: 20, hours: 2, pop: 8.2, desc: "Retro neon district and deep-fried skewers." },
    { category: "city", name: "Universal Studios Japan", city: "Osaka", lat: 34.6654, lng: 135.4323, cost: 70, hours: 8, pop: 8.5, desc: "Super Nintendo World and Harry Potter's Hogsmeade." },
    { category: "food", name: "Kuromon Market & Okonomiyaki", city: "Osaka", lat: 34.6650, lng: 135.5060, cost: 25, hours: 2, pop: 8.2, desc: "Scallops and wagyu skewers, then a griddle pancake." },
    // Hiroshima and west
    { category: "hike", name: "Mount Misen on Miyajima", city: "Hiroshima", lat: 34.2795, lng: 132.3190, cost: 18, hours: 3, pop: 8.3, desc: "Ropeway and trail to the island's sacred summit." },
    { category: "food", name: "Hiroshima Okonomiyaki", city: "Hiroshima", lat: 34.3920, lng: 132.4620, cost: 12, hours: 1, pop: 8.1, desc: "Layered noodle pancakes at Okonomimura's stalls." },
    { category: "cultural", name: "Himeji Castle", city: "Osaka", lat: 34.8394, lng: 134.6939, cost: 7, hours: 3, pop: 8.9, desc: "Japan's finest original castle, the 'White Heron'." },
    { category: "food", name: "Fukuoka Yatai Food Stalls", city: "Fukuoka", lat: 33.5900, lng: 130.4020, cost: 25, hours: 2, pop: 8.4, desc: "Open-air stalls for Hakata tonkotsu ramen by the river." },
    { category: "spiritual", name: "Dazaifu Tenmangu", city: "Fukuoka", lat: 33.5196, lng: 130.5350, cost: 0, hours: 3, pop: 8.0, desc: "A shrine of scholarship with plum trees and mochi." },
    // Central Japan
    { category: "scenic", name: "Kenroku-en Garden", city: "Kanazawa", lat: 36.5625, lng: 136.6623, cost: 3, hours: 2, pop: 8.7, desc: "One of Japan's three great gardens." },
    { category: "city", name: "Higashi Chaya Geisha District", city: "Kanazawa", lat: 36.5725, lng: 136.6665, cost: 5, hours: 2, pop: 8.3, desc: "Wooden teahouses and gold-leaf ice cream." },
    { category: "food", name: "Omicho Market Seafood", city: "Kanazawa", lat: 36.5713, lng: 136.6563, cost: 30, hours: 1.5, pop: 8.2, desc: "Kaisendon bowls piled with Sea of Japan seafood." },
    { category: "city", name: "Takayama Old Town & Morning Market", city: "Takayama", lat: 36.1410, lng: 137.2590, cost: 10, hours: 3, pop: 8.5, desc: "Edo-era merchant streets, sake breweries and Hida beef." },
    { category: "photography", name: "Shirakawa-go Thatched Village", city: "Takayama", lat: 36.2578, lng: 136.9060, cost: 10, hours: 4, pop: 8.8, desc: "Steep gassho-zukuri farmhouses in a mountain valley." },
    { category: "scenic", name: "Matsumoto Castle", city: "Matsumoto", lat: 36.2386, lng: 137.9689, cost: 7, hours: 2, pop: 8.3, desc: "A black 'crow castle' with original wooden interiors." },
    { category: "wildlife", name: "Jigokudani Snow Monkeys", city: "Nagano", lat: 36.7330, lng: 138.4620, cost: 6, hours: 4, pop: 8.5, desc: "Macaques soaking in hot springs, best in winter." },
    { category: "wellness", name: "Ryokan Stay & Kaiseki in Hakone", city: "Hakone", lat: 35.2330, lng: 139.1060, cost: 200, hours: 4, pop: 8.6, desc: "A night in a traditional inn with private onsen and dinner." },
    { category: "scenic", name: "Hakone Ropeway & Owakudani", city: "Hakone", lat: 35.2440, lng: 139.0200, cost: 20, hours: 3, pop: 8.4, desc: "Over steaming sulphur vents, eggs blackened in the springs." },
    // Hokkaido and Okinawa
    { category: "food", name: "Sapporo Ramen & Beer", city: "Sapporo", lat: 43.0620, lng: 141.3540, cost: 25, hours: 2.5, pop: 8.2, desc: "Miso ramen alley and the Sapporo beer museum." },
    { category: "beach", name: "Okinawa Kerama Islands Snorkel", city: "Naha", lat: 26.2000, lng: 127.3000, cost: 80, hours: 7, pop: 8.6, desc: "Turtles and coral in 'Kerama blue' water." },
    { category: "cultural", name: "Shuri Castle & Kokusai Street", city: "Naha", lat: 26.2170, lng: 127.7190, cost: 5, hours: 3, pop: 8.0, desc: "The Ryukyu kingdom's palace and Naha's main street." },
  ],
  details: {
    "teamLab Planets": { booking: { aheadDays: 14, url: "https://www.teamlab.art", notes: "Timed tickets often sell out weeks ahead." } },
    "Shibuya Sky Observation Deck": { booking: { aheadDays: 14, notes: "Sunset slots sell out first." } },
    "Sushi Counter Omakase": { booking: { aheadDays: 30, notes: "Top counters book out a month or more ahead; many need a hotel concierge." } },
    "Universal Studios Japan": { booking: { aheadDays: 14, notes: "Buy Express Passes for Super Nintendo World entry." } },
    "Ryokan Stay & Kaiseki in Hakone": { booking: { aheadDays: 30, notes: "Popular ryokan book out on weekends." }, addTags: ["romantic"] },
    "Jigokudani Snow Monkeys": { bestMonths: [12, 1, 2, 3] },
    "Gion at Dusk": { addTags: ["romantic", "photogenic"], bestTimeOfDay: ["evening"] },
    "Shirakawa-go Thatched Village": { addTags: ["photogenic"] },
  },
};
