import type { MoreSeed } from "./types";

/** Mexico, second pass: deeper Mexico City, Oaxaca, Yucatán; plus Mérida, Bacalar, San Cristóbal, Puerto Vallarta, Holbox, Isla Mujeres. */
export const mexicoMore: MoreSeed = {
  experiences: [
    // Mexico City
    { category: "cultural", name: "National Museum of Anthropology", city: "Mexico City", lat: 19.4260, lng: -99.1860, cost: 6, hours: 3, pop: 9.2, desc: "The Aztec Sun Stone and the best pre-Hispanic collection anywhere." },
    { category: "city", name: "Zócalo & Templo Mayor", city: "Mexico City", lat: 19.4326, lng: -99.1332, cost: 6, hours: 3, pop: 8.8, desc: "The vast main square, the cathedral and the Aztec temple ruins beside it." },
    { category: "scenic", name: "Xochimilco Trajinera Ride", city: "Mexico City", lat: 19.2570, lng: -99.1030, cost: 30, hours: 3, pop: 8.5, desc: "Painted boats, mariachis and floating food vendors on Aztec canals." },
    { category: "city", name: "Roma & Condesa by Bike", city: "Mexico City", lat: 19.4150, lng: -99.1700, cost: 15, hours: 3, pop: 8.4, desc: "Art deco streets, leafy parks and third-wave coffee." },
    { category: "cultural", name: "Palacio de Bellas Artes & Murals", city: "Mexico City", lat: 19.4352, lng: -99.1412, cost: 5, hours: 2, pop: 8.6, desc: "Rivera and Siqueiros murals in an art nouveau palace." },
    { category: "event", name: "Lucha Libre at Arena México", city: "Mexico City", lat: 19.4240, lng: -99.1520, cost: 25, hours: 3, pop: 8.5, desc: "Masked wrestlers and a roaring Tuesday or Friday crowd." },
    { category: "cultural", name: "Chapultepec Castle", city: "Mexico City", lat: 19.4204, lng: -99.1819, cost: 6, hours: 2, pop: 8.3, desc: "An emperor's hilltop castle in the city's great park." },
    { category: "food", name: "Contemporary Mexican Tasting Menu", city: "Mexico City", lat: 19.4320, lng: -99.1950, cost: 120, hours: 2.5, pop: 8.6, desc: "Mole madre and modern Mexican at one of Polanco's acclaimed kitchens." },
    { category: "nightlife", name: "Mezcalerías of Roma Norte", city: "Mexico City", lat: 19.4180, lng: -99.1620, cost: 30, hours: 3, pop: 8.1, desc: "Small-batch mezcal flights in candle-lit bars." },
    // Oaxaca
    { category: "cultural", name: "Monte Albán", city: "Oaxaca", lat: 17.0436, lng: -96.7678, cost: 6, hours: 3, pop: 8.7, desc: "A Zapotec mountaintop city with valley views." },
    { category: "food", name: "Oaxacan Cooking Class & Mole", city: "Oaxaca", lat: 17.0650, lng: -96.7230, cost: 85, hours: 5, pop: 8.6, desc: "Market shopping, then seven moles from scratch." },
    { category: "food", name: "Mercado 20 de Noviembre Smoke Hall", city: "Oaxaca", lat: 17.0580, lng: -96.7270, cost: 12, hours: 1.5, pop: 8.3, desc: "Pick your meat and grill it in the smoky Pasillo de Humo." },
    { category: "cultural", name: "Teotitlán Weavers & Mitla", city: "Oaxaca", lat: 16.9260, lng: -96.3590, cost: 25, hours: 5, pop: 8.2, desc: "Natural-dye rug weavers and geometric Mixtec ruins." },
    // Yucatán and Quintana Roo
    { category: "cultural", name: "Uxmal Ruins", city: "Mérida", lat: 20.3593, lng: -89.7714, cost: 25, hours: 4, pop: 8.6, desc: "Ornate Puuc-style pyramids, quieter than Chichén Itzá." },
    { category: "city", name: "Mérida Centro & Paseo Montejo", city: "Mérida", lat: 20.9670, lng: -89.6230, cost: 0, hours: 3, pop: 8.3, desc: "Colonial mansions, plazas and nightly free music." },
    { category: "food", name: "Yucatecan Cochinita & Sopa de Lima", city: "Mérida", lat: 20.9700, lng: -89.6200, cost: 20, hours: 1.5, pop: 8.3, desc: "Achiote pulled pork and lime soup at Mérida's markets." },
    { category: "swimming", name: "Cuzamá Cenotes by Rail Cart", city: "Mérida", lat: 20.7360, lng: -89.3180, cost: 25, hours: 5, pop: 8.4, desc: "Horse-drawn carts between three underground cenotes." },
    { category: "city", name: "Izamal Yellow City", city: "Mérida", lat: 20.9310, lng: -89.0180, cost: 5, hours: 3, pop: 8.0, desc: "A town painted entirely yellow around a giant convent." },
    { category: "swimming", name: "Gran Cenote & Dos Ojos", city: "Tulum", lat: 20.2460, lng: -87.4640, cost: 30, hours: 4, pop: 8.6, desc: "Snorkel crystal caverns with turtles and stalactites." },
    { category: "wildlife", name: "Sian Ka'an Biosphere Boat", city: "Tulum", lat: 20.0560, lng: -87.4800, cost: 110, hours: 7, pop: 8.4, desc: "Dolphins, manatees and a float down an ancient Maya canal." },
    { category: "cultural", name: "Cobá Ruins by Bike", city: "Tulum", lat: 20.4950, lng: -87.7360, cost: 15, hours: 4, pop: 8.2, desc: "Jungle paths between pyramids, by rental bike." },
    { category: "swimming", name: "Bacalar Lagoon of Seven Colours", city: "Bacalar", lat: 18.6780, lng: -88.3920, cost: 25, hours: 4, pop: 8.7, desc: "Sail or paddle a freshwater lagoon of blues and greens." },
    { category: "wildlife", name: "Holbox Whale Sharks", city: "Holbox", lat: 21.5220, lng: -87.3780, cost: 130, hours: 6, pop: 8.6, desc: "Swim beside whale sharks, June to September.", bestSeason: ["Jun", "Jul", "Aug", "Sep"] },
    { category: "beach", name: "Holbox Island Beaches", city: "Holbox", lat: 21.5250, lng: -87.3760, cost: 5, hours: 4, pop: 8.4, desc: "Car-free sand streets, flamingos and bioluminescent nights." },
    { category: "beach", name: "Isla Mujeres Playa Norte", city: "Isla Mujeres", lat: 21.2610, lng: -86.7520, cost: 15, hours: 5, pop: 8.4, desc: "Calm shallow turquoise water, a ferry ride from Cancún." },
    { category: "swimming", name: "Cozumel Palancar Reef Dive", city: "Cozumel", lat: 20.3000, lng: -87.0300, cost: 110, hours: 5, pop: 8.4, desc: "Drift diving one of the world's great reef walls." },
    // Highlands and Pacific
    { category: "city", name: "San Cristóbal de las Casas", city: "San Cristóbal", lat: 16.7370, lng: -92.6376, cost: 0, hours: 3, pop: 8.5, desc: "A cool-highland colonial town of markets and churches." },
    { category: "scenic", name: "Sumidero Canyon Boat", city: "San Cristóbal", lat: 16.8300, lng: -93.0800, cost: 25, hours: 5, pop: 8.4, desc: "Kilometre-high canyon walls with crocodiles below." },
    { category: "cultural", name: "San Juan Chamula Village", city: "San Cristóbal", lat: 16.7880, lng: -92.6880, cost: 15, hours: 3, pop: 8.1, desc: "A Tzotzil Maya church filled with pine needles and candles." },
    { category: "cultural", name: "Palenque Ruins", city: "Palenque", lat: 17.4840, lng: -92.0460, cost: 10, hours: 4, pop: 8.8, desc: "Maya temples rising out of howler-monkey jungle." },
    { category: "beach", name: "Puerto Vallarta Malecón & Beaches", city: "Puerto Vallarta", lat: 20.6100, lng: -105.2340, cost: 10, hours: 4, pop: 8.2, desc: "Seafront promenade, sculptures and Zona Romántica beaches." },
    { category: "wildlife", name: "Islas Marietas & Hidden Beach", city: "Puerto Vallarta", lat: 20.7000, lng: -105.5650, cost: 100, hours: 7, pop: 8.5, desc: "Swim through a tunnel to a beach inside a crater." },
    { category: "food", name: "Tequila Town Distillery Tour", city: "Guadalajara", lat: 20.8820, lng: -103.8370, cost: 60, hours: 8, pop: 8.4, desc: "Blue agave fields and the distilleries of Tequila." },
    { category: "city", name: "Guadalajara Centro & Mariachi", city: "Guadalajara", lat: 20.6767, lng: -103.3475, cost: 20, hours: 4, pop: 8.1, desc: "Orozco murals and mariachi in the Plaza de los Mariachis." },
    { category: "city", name: "Puebla Cholula Pyramid", city: "Puebla", lat: 19.0576, lng: -98.3020, cost: 5, hours: 3, pop: 8.2, desc: "A church atop the world's largest pyramid by volume." },
    { category: "city", name: "Callejoneadas & Mummy Museum", city: "Guanajuato", lat: 21.0170, lng: -101.2560, cost: 15, hours: 3, pop: 8.0, desc: "A singing student procession through the alleys at night." },
    { category: "wellness", name: "San Miguel Hot Springs & Rooftops", city: "San Miguel de Allende", lat: 20.9140, lng: -100.7440, cost: 25, hours: 4, pop: 8.2, desc: "La Gruta's tunnel pools, then sunset from a rooftop bar." },
  ],
  details: {
    "Holbox Whale Sharks": { booking: { aheadDays: 7, notes: "Licensed boats only, in season." }, bestMonths: [6, 7, 8, 9] },
    "Islas Marietas & Hidden Beach": { booking: { aheadDays: 14, notes: "Daily visitor caps; book a permitted operator." } },
    "Contemporary Mexican Tasting Menu": { booking: { aheadDays: 21, notes: "The best-known tables book out weeks ahead." } },
    "Lucha Libre at Arena México": { booking: { aheadDays: 2, notes: "Shows Tuesday, Friday and Sunday." } },
    "Bacalar Lagoon of Seven Colours": { addTags: ["photogenic", "romantic"] },
  },
};
