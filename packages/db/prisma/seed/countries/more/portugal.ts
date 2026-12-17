import type { MoreSeed } from "./types";

/** Portugal, second pass: deeper Lisbon, Porto, Algarve; plus Coimbra, Óbidos, Madeira, Azores, Aveiro, Comporta. */
export const portugalMore: MoreSeed = {
  experiences: [
    // Lisbon
    { category: "cultural", name: "Gulbenkian Museum & Garden", city: "Lisbon", lat: 38.7375, lng: -9.1540, cost: 15, hours: 2.5, pop: 8.3, desc: "From Egyptian treasures to Lalique, in a modernist garden." },
    { category: "cultural", name: "National Tile Museum", city: "Lisbon", lat: 38.7250, lng: -9.1135, cost: 8, hours: 2, pop: 8.2, desc: "Five centuries of azulejos in a convent with a gilded chapel." },
    { category: "city", name: "LX Factory & Pink Street", city: "Lisbon", lat: 38.7036, lng: -9.1785, cost: 15, hours: 2.5, pop: 8.0, desc: "Old factories turned bookshops and cafés, then Cais do Sodré's bars." },
    { category: "food", name: "Pastéis de Belém", city: "Lisbon", lat: 38.6975, lng: -9.2033, cost: 6, hours: 1, pop: 8.7, desc: "The original custard tart bakery, since 1837." },
    { category: "food", name: "Seafood Feast at a Cervejaria", city: "Lisbon", lat: 38.7210, lng: -9.1440, cost: 45, hours: 2, pop: 8.5, desc: "Clams, tiger prawns and a steak sandwich to finish, Lisbon style." },
    { category: "photography", name: "Senhora do Monte Viewpoint", city: "Lisbon", lat: 38.7192, lng: -9.1325, cost: 0, hours: 1, pop: 8.3, desc: "The highest miradouro, with the castle and river at sunset." },
    { category: "beach", name: "Costa da Caparica Beaches", city: "Lisbon", lat: 38.6410, lng: -9.2380, cost: 5, hours: 5, pop: 8.0, desc: "Long Atlantic beaches and surf shacks across the river." },
    { category: "cultural", name: "Quinta da Regaleira", city: "Sintra", lat: 38.7963, lng: -9.3961, cost: 15, hours: 2.5, pop: 9.0, desc: "Mystic gardens with a spiral initiation well and tunnels." },
    { category: "scenic", name: "Cabo da Roca", city: "Sintra", lat: 38.7804, lng: -9.4989, cost: 0, hours: 1.5, pop: 8.2, desc: "Continental Europe's westernmost cliffs." },
    // Porto
    { category: "cultural", name: "São Bento Station & Cathedral", city: "Porto", lat: 41.1456, lng: -8.6106, cost: 5, hours: 2, pop: 8.6, desc: "20,000 blue tiles in the station hall, then the Sé above it." },
    { category: "food", name: "Francesinha & Bolhão Market", city: "Porto", lat: 41.1490, lng: -8.6060, cost: 20, hours: 2, pop: 8.3, desc: "The meat-and-cheese sandwich drowned in beer sauce, after the market." },
    { category: "scenic", name: "Douro Six Bridges Cruise", city: "Porto", lat: 41.1405, lng: -8.6130, cost: 18, hours: 1, pop: 8.2, desc: "A rabelo boat under Porto's iron bridges." },
    { category: "photography", name: "Dom Luís I Bridge at Sunset", city: "Porto", lat: 41.1395, lng: -8.6095, cost: 0, hours: 1.5, pop: 8.8, desc: "Walk the top deck, then watch the sun drop from the Serra do Pilar." },
    { category: "city", name: "Foz do Douro & Matosinhos Seafood", city: "Porto", lat: 41.1550, lng: -8.6800, cost: 40, hours: 4, pop: 8.2, desc: "A tram to the sea, then grilled fish in Matosinhos." },
    { category: "cultural", name: "Serralves Museum & Park", city: "Porto", lat: 41.1597, lng: -8.6600, cost: 20, hours: 3, pop: 8.0, desc: "Contemporary art in a pink art deco villa and gardens." },
    { category: "scenic", name: "Pinhão Quintas & Vineyards", city: "Peso da Régua", lat: 41.1900, lng: -7.5450, cost: 40, hours: 4, pop: 8.5, desc: "Tastings on the terraces where port is born." },
    // Algarve
    { category: "hike", name: "Seven Hanging Valleys Trail", city: "Lagos", lat: 37.0890, lng: -8.4380, cost: 0, hours: 4, pop: 8.8, desc: "Clifftop walk from Marinha beach to Benagil." },
    { category: "beach", name: "Praia da Marinha", city: "Lagos", lat: 37.0900, lng: -8.4120, cost: 0, hours: 3, pop: 8.7, desc: "Golden sand under ochre stacks, often called Europe's best beach." },
    { category: "scenic", name: "Sagres & Cabo de São Vicente", city: "Lagos", lat: 37.0225, lng: -8.9960, cost: 3, hours: 4, pop: 8.3, desc: "The end-of-the-world cape at sunset, and surf beaches nearby." },
    { category: "food", name: "Cataplana Dinner in Lagos", city: "Lagos", lat: 37.1020, lng: -8.6740, cost: 40, hours: 2, pop: 8.0, desc: "Seafood stew cooked in a copper clam-shell pot." },
    { category: "wildlife", name: "Ria Formosa Islands", city: "Faro", lat: 37.0100, lng: -7.9300, cost: 30, hours: 4, pop: 8.2, desc: "Boat through lagoons to sandbar islands, with flamingos." },
    { category: "city", name: "Tavira Old Town & Ilha de Tavira", city: "Faro", lat: 37.1270, lng: -7.6500, cost: 10, hours: 5, pop: 8.2, desc: "A Roman bridge, church towers and a beach island." },
    // Centre
    { category: "cultural", name: "Coimbra University & Joanina Library", city: "Coimbra", lat: 40.2075, lng: -8.4260, cost: 14, hours: 3, pop: 8.6, desc: "A baroque library guarded by bats, in one of Europe's oldest universities." },
    { category: "music", name: "Coimbra Fado", city: "Coimbra", lat: 40.2090, lng: -8.4290, cost: 15, hours: 1, pop: 8.0, desc: "Student fado sung by men in black capes." },
    { category: "city", name: "Óbidos Walled Village", city: "Óbidos", lat: 39.3600, lng: -9.1570, cost: 5, hours: 2.5, pop: 8.3, desc: "Walk the walls, then ginjinha in a chocolate cup." },
    { category: "cultural", name: "Batalha & Alcobaça Monasteries", city: "Óbidos", lat: 39.6590, lng: -8.8250, cost: 15, hours: 4, pop: 8.1, desc: "Two UNESCO Gothic monasteries north of Óbidos." },
    { category: "city", name: "Aveiro Canals & Costa Nova", city: "Aveiro", lat: 40.6405, lng: -8.6538, cost: 15, hours: 4, pop: 8.0, desc: "Painted moliceiro boats and candy-striped beach houses." },
    { category: "food", name: "Évora Alentejo Wine & Lunch", city: "Évora", lat: 38.5710, lng: -7.9100, cost: 40, hours: 3, pop: 8.0, desc: "Black pork, migas and robust Alentejo reds." },
    { category: "beach", name: "Comporta Rice Fields & Beaches", city: "Comporta", lat: 38.3800, lng: -8.7840, cost: 10, hours: 5, pop: 8.1, desc: "Stork-dotted rice paddies and empty dunes south of Lisbon." },
    // Islands
    { category: "hike", name: "Pico do Arieiro to Pico Ruivo", city: "Funchal", lat: 32.7350, lng: -16.9280, cost: 0, hours: 6, pop: 8.9, desc: "A ridge trail above the clouds between Madeira's highest peaks." },
    { category: "hike", name: "Levada das 25 Fontes", city: "Funchal", lat: 32.7590, lng: -17.1340, cost: 5, hours: 4, pop: 8.5, desc: "Walk an irrigation channel through laurel forest to waterfalls." },
    { category: "city", name: "Funchal Market & Monte Toboggan", city: "Funchal", lat: 32.6480, lng: -16.9070, cost: 40, hours: 3, pop: 8.3, desc: "Exotic fruit, a cable car up, and a wicker sled ride down." },
    { category: "scenic", name: "Sete Cidades Crater Lakes", city: "Ponta Delgada", lat: 37.8580, lng: -25.7900, cost: 0, hours: 4, pop: 8.8, desc: "Twin blue and green lakes in a volcanic crater." },
    { category: "wildlife", name: "Azores Whale Watching", city: "Ponta Delgada", lat: 37.7400, lng: -25.6650, cost: 65, hours: 3, pop: 8.6, desc: "Sperm whales and dolphins in mid-Atlantic waters." },
    { category: "wellness", name: "Furnas Hot Springs & Cozido", city: "Ponta Delgada", lat: 37.7720, lng: -25.3110, cost: 30, hours: 4, pop: 8.4, desc: "Iron-red thermal pools and a stew cooked underground by the volcano." },
  ],
  details: {
    "Quinta da Regaleira": { booking: { aheadDays: 3, notes: "Timed tickets; arrive at opening to see the well before the crowds." } },
    "Coimbra University & Joanina Library": { booking: { aheadDays: 3, notes: "Library visits are timed and limited." } },
    "Azores Whale Watching": { booking: { aheadDays: 3, notes: "Book with an operator that follows the whale-watching code." }, bestMonths: [4, 5, 6, 7, 8, 9, 10] },
    "Senhora do Monte Viewpoint": { addTags: ["romantic", "photogenic"] },
    "Praia da Marinha": { addTags: ["photogenic"] },
  },
};
