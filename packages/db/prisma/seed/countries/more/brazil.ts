import type { MoreSeed } from "./types";

/** Brazil, second pass: deeper Rio, Salvador, São Paulo, Foz; plus Florianópolis, Bonito, Jericoacoara, Recife and Olinda, Ilha Grande, Búzios, Belo Horizonte. */
export const brazilMore: MoreSeed = {
  experiences: [
    // Rio de Janeiro
    { category: "hike", name: "Dois Irmãos Hike & Vidigal", city: "Rio de Janeiro", lat: -22.9880, lng: -43.2400, cost: 15, hours: 3, pop: 8.5, desc: "A short steep climb with the best view of Ipanema and Lagoa." },
    { category: "scenic", name: "Tijuca Forest Waterfalls", city: "Rio de Janeiro", lat: -22.9500, lng: -43.2800, cost: 30, hours: 4, pop: 8.2, desc: "The world's largest urban rainforest, with falls and monkeys." },
    { category: "cultural", name: "Museum of Tomorrow & Porto Maravilha", city: "Rio de Janeiro", lat: -22.8940, lng: -43.1800, cost: 6, hours: 2.5, pop: 8.0, desc: "Calatrava's science museum and the revived port murals." },
    { category: "event", name: "Maracanã Football Match", city: "Rio de Janeiro", lat: -22.9121, lng: -43.2302, cost: 40, hours: 3.5, pop: 8.6, desc: "Flamengo or Fluminense in the legendary stadium." },
    { category: "food", name: "Churrascaria Rodízio Dinner", city: "Rio de Janeiro", lat: -22.9700, lng: -43.1850, cost: 55, hours: 2, pop: 8.3, desc: "Endless skewers of picanha carved at the table." },
    { category: "photography", name: "Arpoador Rock Sunset", city: "Rio de Janeiro", lat: -22.9890, lng: -43.1920, cost: 0, hours: 1.5, pop: 8.8, desc: "Locals applaud the sun setting behind Dois Irmãos." },
    { category: "adventure", name: "Hang Gliding over São Conrado", city: "Rio de Janeiro", lat: -22.9980, lng: -43.2800, cost: 150, hours: 2, pop: 8.4, desc: "Tandem flight from Pedra Bonita down to the beach." },
    { category: "beach", name: "Ilha Grande Lopes Mendes", city: "Ilha Grande", lat: -23.1680, lng: -44.1400, cost: 20, hours: 6, pop: 8.7, desc: "A car-free jungle island with one of Brazil's best beaches." },
    { category: "beach", name: "Búzios Beaches & Rua das Pedras", city: "Búzios", lat: -22.7580, lng: -41.8870, cost: 25, hours: 5, pop: 8.3, desc: "A peninsula of small coves and a lively evening strip." },
    // Paraty
    { category: "swimming", name: "Paraty Waterfalls & Cachaça", city: "Paraty", lat: -23.1900, lng: -44.7700, cost: 25, hours: 5, pop: 8.1, desc: "Natural rock slides and cachaça distilleries in the hills." },
    // São Paulo
    { category: "cultural", name: "MASP & Ibirapuera Park", city: "São Paulo", lat: -23.5614, lng: -46.6559, cost: 15, hours: 4, pop: 8.3, desc: "A museum floating on red pillars, then Niemeyer's park." },
    { category: "city", name: "Beco do Batman Street Art", city: "São Paulo", lat: -23.5560, lng: -46.6880, cost: 0, hours: 2, pop: 8.1, desc: "Alleys covered in murals in Vila Madalena." },
    { category: "food", name: "São Paulo Japanese Liberdade & Pizza", city: "São Paulo", lat: -23.5590, lng: -46.6340, cost: 35, hours: 3, pop: 8.2, desc: "The largest Japanese community outside Japan, then a paulistana pizza." },
    { category: "nightlife", name: "Vila Madalena Bars", city: "São Paulo", lat: -23.5530, lng: -46.6900, cost: 30, hours: 3, pop: 8.0, desc: "Botecos and live samba in South America's biggest city." },
    // Salvador and Bahia
    { category: "music", name: "Olodum Drumming in Pelourinho", city: "Salvador", lat: -12.9720, lng: -38.5090, cost: 15, hours: 2, pop: 8.4, desc: "Afro-Brazilian samba-reggae rehearsals in the old town." },
    { category: "beach", name: "Morro de São Paulo", city: "Salvador", lat: -13.3800, lng: -38.9120, cost: 40, hours: 8, pop: 8.4, desc: "A car-free island village and numbered beaches, by catamaran." },
    { category: "cultural", name: "Capoeira & Mercado Modelo", city: "Salvador", lat: -12.9740, lng: -38.5130, cost: 10, hours: 2, pop: 8.1, desc: "Capoeira circles, handicrafts and the Lacerda Elevator." },
    { category: "beach", name: "Praia do Forte & Turtle Project", city: "Salvador", lat: -12.5790, lng: -38.0000, cost: 15, hours: 6, pop: 8.1, desc: "Natural pools and a sea turtle conservation centre." },
    { category: "hike", name: "Morro do Pai Inácio Sunset", city: "Lençóis", lat: -12.4550, lng: -41.4740, cost: 5, hours: 2.5, pop: 8.5, desc: "A table mountain with the Chapada's best sunset view." },
    { category: "swimming", name: "Poço Encantado & Blue Caves", city: "Lençóis", lat: -12.9390, lng: -41.0880, cost: 30, hours: 7, pop: 8.4, desc: "Sunbeams turn an underground lake electric blue." },
    // Northeast
    { category: "beach", name: "Jericoacoara Dunes & Pedra Furada", city: "Jericoacoara", lat: -2.7970, lng: -40.5130, cost: 10, hours: 4, pop: 8.7, desc: "Sunset from the great dune and a walk to the rock arch." },
    { category: "adventure", name: "Jeri Kitesurfing", city: "Jericoacoara", lat: -2.7930, lng: -40.4900, cost: 80, hours: 3, pop: 8.4, desc: "Steady trade winds and shallow lagoons, July to January." },
    { category: "swimming", name: "Lagoa do Paraíso Hammocks", city: "Jericoacoara", lat: -2.8370, lng: -40.4430, cost: 25, hours: 4, pop: 8.4, desc: "Hammocks strung in a clear freshwater lagoon." },
    { category: "city", name: "Olinda Colonial Hilltown", city: "Recife", lat: -8.0120, lng: -34.8550, cost: 5, hours: 3, pop: 8.3, desc: "Painted houses, baroque churches and frevo music." },
    { category: "beach", name: "Porto de Galinhas Natural Pools", city: "Recife", lat: -8.5030, lng: -35.0000, cost: 20, hours: 6, pop: 8.4, desc: "Raft out to reef pools full of fish at low tide." },
    { category: "wildlife", name: "Noronha Dolphins at Baía dos Golfinhos", city: "Fernando de Noronha", lat: -3.8580, lng: -32.4400, cost: 0, hours: 2, pop: 8.5, desc: "Hundreds of spinner dolphins seen from the clifftop at dawn." },
    { category: "beach", name: "Baía do Sancho", city: "Fernando de Noronha", lat: -3.8550, lng: -32.4430, cost: 0, hours: 4, pop: 9.0, desc: "Down a cliff ladder to one of the world's top-rated beaches." },
    // South and centre
    { category: "beach", name: "Florianópolis Beaches & Lagoa", city: "Florianópolis", lat: -27.6000, lng: -48.4800, cost: 15, hours: 5, pop: 8.4, desc: "Forty-odd beaches, surf and a lagoon of oyster bars." },
    { category: "hike", name: "Lagoinha do Leste Trail", city: "Florianópolis", lat: -27.7700, lng: -48.4900, cost: 0, hours: 4, pop: 8.3, desc: "Through Atlantic forest to a wild beach with a lagoon." },
    { category: "swimming", name: "Bonito River Floating", city: "Bonito", lat: -21.1260, lng: -56.4880, cost: 70, hours: 4, pop: 8.8, desc: "Snorkel downstream with fish in crystal-clear spring rivers." },
    { category: "nature", name: "Gruta do Lago Azul", city: "Bonito", lat: -21.1450, lng: -56.5900, cost: 25, hours: 2, pop: 8.4, desc: "A cave with a deep sapphire lake." },
    { category: "nature", name: "Iguaçu Falls Argentine Side", city: "Foz do Iguaçu", lat: -25.6950, lng: -54.4370, cost: 35, hours: 6, pop: 9.1, desc: "Catwalks to the edge of the Devil's Throat." },
    { category: "adventure", name: "Macuco Boat Safari", city: "Foz do Iguaçu", lat: -25.6600, lng: -54.4400, cost: 70, hours: 2, pop: 8.5, desc: "A speedboat right into the spray of the falls." },
    { category: "wildlife", name: "Parque das Aves", city: "Foz do Iguaçu", lat: -25.6170, lng: -54.4820, cost: 20, hours: 2, pop: 8.2, desc: "Walk-through aviaries of toucans and macaws." },
    { category: "cultural", name: "Inhotim Art Park", city: "Belo Horizonte", lat: -20.1240, lng: -44.2240, cost: 25, hours: 7, pop: 8.7, desc: "Giant contemporary art pavilions in a botanical garden." },
    { category: "wildlife", name: "Amazon Pink Dolphins & Piranha Fishing", city: "Manaus", lat: -3.1000, lng: -60.3000, cost: 60, hours: 5, pop: 8.3, desc: "River trips into the flooded forest." },
    { category: "cultural", name: "Teatro Amazonas", city: "Manaus", lat: -3.1302, lng: -60.0234, cost: 8, hours: 1.5, pop: 8.2, desc: "The rubber-boom opera house in the middle of the jungle." },
  ],
  details: {
    "Maracanã Football Match": { booking: { aheadDays: 7, notes: "Buy from club sites or a trusted tour; avoid touts." } },
    "Bonito River Floating": { booking: { aheadDays: 14, notes: "All Bonito tours are capped and booked through local agencies." } },
    "Hang Gliding over São Conrado": { booking: { aheadDays: 2, notes: "Licensed instructors only; weather dependent." } },
    "Iguaçu Falls Argentine Side": { booking: { aheadDays: 1, notes: "Crosses into Argentina: bring your passport and check entry rules." } },
    "Baía do Sancho": { addTags: ["photogenic"] },
    "Arpoador Rock Sunset": { addTags: ["romantic", "photogenic"] },
    "Jeri Kitesurfing": { bestMonths: [7, 8, 9, 10, 11, 12, 1] },
  },
};
