import type { MoreSeed } from "./types";

/** Spain, second pass: deeper Barcelona, Madrid, Seville, Granada, Valencia, San Sebastián; plus Toledo, Segovia, Bilbao, Cádiz, Mallorca, Salamanca. */
export const spainMore: MoreSeed = {
  experiences: [
    // Barcelona
    { category: "city", name: "Gothic Quarter & El Born", city: "Barcelona", lat: 41.3833, lng: 2.1777, cost: 0, hours: 2.5, pop: 8.8, desc: "Medieval alleys, the cathedral and Santa Maria del Mar." },
    { category: "cultural", name: "Casa Batlló & Passeig de Gràcia", city: "Barcelona", lat: 41.3916, lng: 2.1650, cost: 35, hours: 2, pop: 9.0, desc: "Gaudí's dragon-backed house and La Pedrera along the grand boulevard." },
    { category: "cultural", name: "Picasso Museum", city: "Barcelona", lat: 41.3852, lng: 2.1810, cost: 15, hours: 2, pop: 8.4, desc: "The young Picasso's work in five medieval palaces." },
    { category: "beach", name: "Barceloneta Beach & Paella", city: "Barcelona", lat: 41.3784, lng: 2.1925, cost: 30, hours: 3.5, pop: 8.3, desc: "A swim, then seafood paella at a beachfront chiringuito." },
    { category: "photography", name: "Bunkers del Carmel Sunset", city: "Barcelona", lat: 41.4190, lng: 2.1617, cost: 0, hours: 1.5, pop: 8.5, desc: "Civil War anti-aircraft bunkers with a 360° city view." },
    { category: "music", name: "Palau de la Música Catalana", city: "Barcelona", lat: 41.3875, lng: 2.1753, cost: 30, hours: 2, pop: 8.5, desc: "A concert under the modernista stained-glass skylight." },
    { category: "nightlife", name: "Vermouth & El Born Bars", city: "Barcelona", lat: 41.3850, lng: 2.1830, cost: 30, hours: 3, pop: 8.0, desc: "Vermut hour, then cocktail bars in the narrow streets of El Born." },
    // Madrid
    { category: "cultural", name: "Reina Sofía & Guernica", city: "Madrid", lat: 40.4080, lng: -3.6945, cost: 12, hours: 2.5, pop: 8.7, desc: "Picasso's Guernica, Dalí and Miró." },
    { category: "scenic", name: "Retiro Park & Crystal Palace", city: "Madrid", lat: 40.4153, lng: -3.6845, cost: 0, hours: 2, pop: 8.5, desc: "Rowboats on the lake and a glass pavilion among chestnut trees." },
    { category: "cultural", name: "Royal Palace of Madrid", city: "Madrid", lat: 40.4180, lng: -3.7143, cost: 14, hours: 2, pop: 8.5, desc: "Western Europe's largest royal palace, 3,400 rooms of it." },
    { category: "food", name: "Mercado de San Miguel & Plaza Mayor", city: "Madrid", lat: 40.4153, lng: -3.7089, cost: 25, hours: 2, pop: 8.3, desc: "Oysters and croquetas in an iron market by the grand square." },
    { category: "music", name: "Flamenco at a Madrid Tablao", city: "Madrid", lat: 40.4165, lng: -3.7050, cost: 45, hours: 1.5, pop: 8.4, desc: "Raw, close-up flamenco in a small cellar." },
    { category: "food", name: "Churros & Chocolate at San Ginés", city: "Madrid", lat: 40.4169, lng: -3.7068, cost: 8, hours: 1, pop: 8.0, desc: "The 1894 chocolatería, open almost round the clock." },
    { category: "cultural", name: "Toledo Old City", city: "Toledo", lat: 39.8628, lng: -4.0273, cost: 15, hours: 5, pop: 8.9, desc: "Three cultures on a hill: cathedral, synagogues and El Greco." },
    { category: "cultural", name: "Segovia Aqueduct & Alcázar", city: "Segovia", lat: 40.9480, lng: -4.1180, cost: 12, hours: 5, pop: 8.7, desc: "A perfect Roman aqueduct and a fairy-tale castle." },
    { category: "food", name: "Segovia Roast Suckling Pig", city: "Segovia", lat: 40.9480, lng: -4.1190, cost: 45, hours: 2, pop: 8.0, desc: "Cochinillo carved with a plate at Mesón de Cándido." },
    // Seville and Andalusia
    { category: "cultural", name: "Seville Cathedral & Giralda", city: "Seville", lat: 37.3858, lng: -5.9931, cost: 16, hours: 2, pop: 9.0, desc: "The largest Gothic cathedral in the world and its Moorish bell tower." },
    { category: "photography", name: "Plaza de España", city: "Seville", lat: 37.3772, lng: -5.9869, cost: 0, hours: 1.5, pop: 8.9, desc: "A sweeping tiled crescent with a canal, in María Luisa Park." },
    { category: "city", name: "Triana & Setas de Sevilla", city: "Seville", lat: 37.3930, lng: -5.9918, cost: 15, hours: 3, pop: 8.2, desc: "Ceramics workshops across the river, then sunset on the giant mushrooms." },
    { category: "cultural", name: "Albaicín & Mirador San Nicolás", city: "Granada", lat: 37.1810, lng: -3.5926, cost: 0, hours: 2.5, pop: 8.9, desc: "The old Moorish quarter and the Alhambra glowing at sunset." },
    { category: "food", name: "Granada Free Tapas Crawl", city: "Granada", lat: 37.1765, lng: -3.5979, cost: 25, hours: 2.5, pop: 8.4, desc: "Every drink still comes with a free tapa here." },
    { category: "wellness", name: "Hammam Al Ándalus", city: "Granada", lat: 37.1770, lng: -3.5915, cost: 45, hours: 2, pop: 8.1, desc: "Arab baths by candlelight below the Alhambra hill." },
    { category: "music", name: "Sacromonte Cave Flamenco", city: "Granada", lat: 37.1790, lng: -3.5870, cost: 35, hours: 1.5, pop: 8.3, desc: "Gypsy flamenco inside whitewashed hillside caves." },
    { category: "city", name: "Córdoba Patios & Jewish Quarter", city: "Córdoba", lat: 37.8790, lng: -4.7810, cost: 10, hours: 3, pop: 8.3, desc: "Flower-filled courtyards and the old synagogue." },
    { category: "city", name: "Cádiz Old Town & Beaches", city: "Cádiz", lat: 36.5298, lng: -6.2924, cost: 5, hours: 4, pop: 8.3, desc: "Europe's oldest city on a sea-ringed peninsula, with town beaches." },
    { category: "food", name: "Sherry Bodegas of Jerez", city: "Cádiz", lat: 36.6866, lng: -6.1370, cost: 25, hours: 3, pop: 8.1, desc: "Fino and oloroso in vast cathedral-like bodegas." },
    { category: "cultural", name: "Málaga Picasso & Alcazaba", city: "Málaga", lat: 36.7213, lng: -4.4166, cost: 15, hours: 3, pop: 8.2, desc: "Picasso's hometown museum and a Moorish fortress on the hill." },
    { category: "scenic", name: "Nerja & Frigiliana White Villages", city: "Málaga", lat: 36.7450, lng: -3.8760, cost: 15, hours: 5, pop: 8.3, desc: "Balcony views over the Med and a whitewashed hill village." },
    // Valencia
    { category: "cultural", name: "City of Arts and Sciences", city: "Valencia", lat: 39.4542, lng: -0.3506, cost: 35, hours: 3, pop: 8.7, desc: "Calatrava's futuristic buildings and Europe's largest aquarium." },
    { category: "food", name: "Paella in El Palmar", city: "Valencia", lat: 39.3150, lng: -0.3270, cost: 40, hours: 4, pop: 8.5, desc: "Original paella valenciana in the rice fields of the Albufera." },
    { category: "food", name: "Central Market & Horchata", city: "Valencia", lat: 39.4740, lng: -0.3790, cost: 15, hours: 2, pop: 8.2, desc: "A modernista market hall, then tiger-nut horchata with fartons." },
    { category: "event", name: "Las Fallas", city: "Valencia", lat: 39.4697, lng: -0.3763, cost: 0, hours: 6, pop: 9.0, desc: "Giant satirical sculptures, fireworks, then everything burns.", bestSeason: ["Mar"] },
    // Basque Country and north
    { category: "food", name: "San Sebastián Pintxos Crawl", city: "San Sebastián", lat: 43.3240, lng: -1.9850, cost: 50, hours: 3, pop: 9.1, desc: "Bar to bar in the Parte Vieja for the world's best small bites." },
    { category: "photography", name: "Monte Igueldo Funicular", city: "San Sebastián", lat: 43.3210, lng: -2.0080, cost: 5, hours: 1.5, pop: 8.2, desc: "A 1912 funicular to the view over La Concha bay." },
    { category: "cultural", name: "Guggenheim Bilbao", city: "Bilbao", lat: 43.2687, lng: -2.9340, cost: 18, hours: 3, pop: 8.8, desc: "Gehry's titanium masterpiece and Puppy, the flower dog." },
    { category: "food", name: "Bilbao Casco Viejo Pintxos", city: "Bilbao", lat: 43.2570, lng: -2.9240, cost: 35, hours: 2.5, pop: 8.2, desc: "Plaza Nueva's bars and the seven streets of the old town." },
    { category: "scenic", name: "San Juan de Gaztelugatxe", city: "Bilbao", lat: 43.4472, lng: -2.7847, cost: 0, hours: 4, pop: 8.6, desc: "241 steps to a hermitage on a rock island off the coast." },
    { category: "city", name: "Salamanca Plaza Mayor & University", city: "Salamanca", lat: 40.9650, lng: -5.6640, cost: 10, hours: 3, pop: 8.4, desc: "Golden sandstone and Spain's oldest university." },
    // Islands
    { category: "beach", name: "Mallorca Coves & Caló des Moro", city: "Palma", lat: 39.3160, lng: 3.1370, cost: 10, hours: 5, pop: 8.7, desc: "Turquoise coves backed by pines on the island's southeast." },
    { category: "scenic", name: "Serra de Tramuntana & Valldemossa", city: "Palma", lat: 39.7100, lng: 2.6220, cost: 20, hours: 5, pop: 8.6, desc: "Mountain villages, terraced olive groves and Sóller's wooden train." },
    { category: "cultural", name: "Palma Cathedral & Old Town", city: "Palma", lat: 39.5675, lng: 2.6480, cost: 10, hours: 2.5, pop: 8.4, desc: "La Seu's sea-facing Gothic bulk and Gaudí's canopy inside." },
  ],
  details: {
    "Casa Batlló & Passeig de Gràcia": { booking: { aheadDays: 7, url: "https://www.casabatllo.es", notes: "Timed tickets; early slots are quietest." } },
    "Seville Cathedral & Giralda": { booking: { aheadDays: 3, notes: "Online tickets skip a long queue." } },
    "Palau de la Música Catalana": { booking: { aheadDays: 14, url: "https://www.palaumusica.cat", notes: "Concerts and guided tours both sell out." } },
    "Guggenheim Bilbao": { booking: { aheadDays: 2, url: "https://www.guggenheim-bilbao.eus", notes: "Timed online tickets." } },
    "San Juan de Gaztelugatxe": { booking: { aheadDays: 7, notes: "Free, but a timed access pass is required in summer." } },
    "Las Fallas": { bestMonths: [3] },
    "Bunkers del Carmel Sunset": { addTags: ["photogenic", "hidden-gem"] },
    "Albaicín & Mirador San Nicolás": { addTags: ["romantic", "photogenic"] },
  },
};
