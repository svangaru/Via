import type { MoreSeed } from "./types";

/** Thailand, second pass: deeper Bangkok, Chiang Mai, the islands; plus Chiang Rai, Koh Samui, Koh Tao, Koh Lanta, Pai, Sukhothai, Khao Sok. */
export const thailandMore: MoreSeed = {
  experiences: [
    // Bangkok
    { category: "spiritual", name: "Wat Arun at Sunset", city: "Bangkok", lat: 13.7437, lng: 100.4888, cost: 3, hours: 1.5, pop: 9.0, desc: "The Temple of Dawn's porcelain spires, glowing across the river." },
    { category: "city", name: "Chatuchak Weekend Market", city: "Bangkok", lat: 13.7999, lng: 100.5505, cost: 20, hours: 4, pop: 8.6, desc: "15,000 stalls of everything, plus coconut ice cream." },
    { category: "food", name: "Chinatown Night Food Walk", city: "Bangkok", lat: 13.7400, lng: 100.5090, cost: 25, hours: 3, pop: 8.8, desc: "Yaowarat Road's neon, seafood and noodle stalls after dark." },
    { category: "scenic", name: "Chao Phraya & Klong Boat", city: "Bangkok", lat: 13.7500, lng: 100.4900, cost: 20, hours: 2.5, pop: 8.3, desc: "Long-tail through Thonburi's canals of stilt houses." },
    { category: "cultural", name: "Jim Thompson House", city: "Bangkok", lat: 13.7493, lng: 100.5283, cost: 8, hours: 1.5, pop: 8.1, desc: "Teak houses of the American who revived Thai silk." },
    { category: "wellness", name: "Thai Massage at Wat Pho School", city: "Bangkok", lat: 13.7465, lng: 100.4930, cost: 15, hours: 1.5, pop: 8.4, desc: "A traditional massage where the craft is taught." },
    { category: "nightlife", name: "Sukhumvit Speakeasies", city: "Bangkok", lat: 13.7300, lng: 100.5700, cost: 40, hours: 3, pop: 8.0, desc: "Hidden cocktail bars in Thonglor and Ekkamai." },
    { category: "city", name: "Maeklong Railway & Floating Market", city: "Bangkok", lat: 13.4070, lng: 100.0010, cost: 25, hours: 6, pop: 8.2, desc: "A market that folds up for passing trains, then canal boats." },
    // Chiang Mai and the north
    { category: "spiritual", name: "Doi Suthep Temple", city: "Chiang Mai", lat: 18.8048, lng: 98.9215, cost: 2, hours: 3, pop: 8.9, desc: "A golden chedi on the mountain above the city, up 306 steps." },
    { category: "food", name: "Sunday Walking Street & Khao Soi", city: "Chiang Mai", lat: 18.7880, lng: 98.9890, cost: 15, hours: 3, pop: 8.5, desc: "Night market crafts, then curry noodle soup, the city's dish." },
    { category: "nightlife", name: "Nimman Bars & Night Bazaar", city: "Chiang Mai", lat: 18.7990, lng: 98.9680, cost: 20, hours: 3, pop: 8.0, desc: "Craft beer and live music in the hip Nimman district." },
    { category: "cultural", name: "White Temple (Wat Rong Khun)", city: "Chiang Rai", lat: 19.8243, lng: 99.7633, cost: 3, hours: 2, pop: 8.8, desc: "A dazzling white and mirrored contemporary temple." },
    { category: "cultural", name: "Blue Temple & Golden Triangle", city: "Chiang Rai", lat: 19.9100, lng: 99.8400, cost: 10, hours: 5, pop: 8.2, desc: "A sapphire temple, then where Thailand, Laos and Myanmar meet." },
    { category: "scenic", name: "Pai Canyon & Hot Springs", city: "Pai", lat: 19.3270, lng: 98.4300, cost: 5, hours: 4, pop: 8.3, desc: "Sunset on the canyon ridges, a soak in valley hot springs." },
    { category: "cultural", name: "Sukhothai Historical Park by Bike", city: "Sukhothai", lat: 17.0185, lng: 99.7040, cost: 8, hours: 4, pop: 8.5, desc: "Cycle among lotus ponds and Buddhas of the first Thai kingdom." },
    { category: "cultural", name: "Death Railway & River Kwai Bridge", city: "Kanchanaburi", lat: 14.0410, lng: 99.5040, cost: 10, hours: 4, pop: 8.2, desc: "The WWII bridge, a museum and a ride on the line." },
    // Andaman coast
    { category: "beach", name: "Hong Islands Kayak", city: "Krabi", lat: 8.0800, lng: 98.6800, cost: 45, hours: 6, pop: 8.4, desc: "Paddle into a hidden lagoon ringed by limestone." },
    { category: "nature", name: "Tiger Cave Temple Climb", city: "Krabi", lat: 8.1270, lng: 98.9230, cost: 0, hours: 3, pop: 8.1, desc: "1,260 steps to a golden Buddha and jungle views." },
    { category: "food", name: "Ao Nang Seafood Dinner", city: "Krabi", lat: 8.0360, lng: 98.8180, cost: 25, hours: 2, pop: 8.0, desc: "Grilled fish by the beach as long-tails come in." },
    { category: "beach", name: "Phang Nga Bay & James Bond Island", city: "Phuket", lat: 8.2750, lng: 98.5010, cost: 55, hours: 7, pop: 8.5, desc: "Sea caves and karst towers by boat and canoe." },
    { category: "spiritual", name: "Big Buddha & Promthep Cape Sunset", city: "Phuket", lat: 7.8275, lng: 98.3125, cost: 0, hours: 3, pop: 8.2, desc: "A 45 m marble Buddha, then the island's sunset point." },
    { category: "swimming", name: "Similan Islands Snorkel", city: "Phuket", lat: 8.6500, lng: 97.6500, cost: 110, hours: 10, pop: 8.7, desc: "World-class clear water and reef, Oct to May.", bestSeason: ["Nov", "Dec", "Jan", "Feb", "Mar", "Apr"] },
    { category: "nature", name: "Khao Sok Lake & Rainforest", city: "Khao Sok", lat: 8.9500, lng: 98.5300, cost: 80, hours: 8, pop: 8.7, desc: "Floating bungalows on a jade lake among ancient jungle." },
    { category: "beach", name: "Koh Lanta Long Beaches", city: "Koh Lanta", lat: 7.6000, lng: 99.0300, cost: 10, hours: 5, pop: 8.3, desc: "Quiet sand and sunsets on a laid-back island." },
    { category: "swimming", name: "Koh Rok & Four Islands Snorkel", city: "Koh Lanta", lat: 7.2200, lng: 99.0700, cost: 50, hours: 7, pop: 8.4, desc: "Snorkel the Emerald Cave and coral of the outer islands." },
    // Gulf islands
    { category: "beach", name: "Ang Thong Marine Park", city: "Koh Samui", lat: 9.6500, lng: 99.6700, cost: 60, hours: 8, pop: 8.6, desc: "42 islands, a hidden green lake and kayaking." },
    { category: "beach", name: "Chaweng & Lamai Beaches", city: "Koh Samui", lat: 9.5300, lng: 100.0600, cost: 10, hours: 4, pop: 8.1, desc: "Palm-backed beaches with plenty of places to eat." },
    { category: "wellness", name: "Koh Samui Spa Retreat", city: "Koh Samui", lat: 9.5000, lng: 100.0200, cost: 70, hours: 3, pop: 8.2, desc: "Jungle spa treatments overlooking the gulf." },
    { category: "swimming", name: "Koh Tao Dive & Snorkel", city: "Koh Tao", lat: 10.0950, lng: 99.8400, cost: 60, hours: 5, pop: 8.6, desc: "Thailand's cheapest place to learn to dive, with turtles." },
    { category: "photography", name: "Koh Nang Yuan Viewpoint", city: "Koh Tao", lat: 10.1170, lng: 99.8130, cost: 15, hours: 3, pop: 8.7, desc: "Three islands joined by sandbars, seen from the summit." },
    { category: "beach", name: "Thong Nai Pan Beach", city: "Ko Pha-ngan", lat: 9.8000, lng: 100.0600, cost: 10, hours: 4, pop: 8.2, desc: "A calm jungle-backed bay, far from the party beach." },
  ],
  details: {
    "Similan Islands Snorkel": { booking: { aheadDays: 7, notes: "The park closes mid-May to mid-October; tours fill in high season." }, bestMonths: [11, 12, 1, 2, 3, 4] },
    "Khao Sok Lake & Rainforest": { booking: { aheadDays: 7, notes: "Floating bungalow stays need booking." } },
    "Wat Arun at Sunset": { addTags: ["photogenic", "romantic"] },
    "Koh Nang Yuan Viewpoint": { addTags: ["photogenic"] },
    "Chinatown Night Food Walk": { bestTimeOfDay: ["evening", "night"] },
  },
};
