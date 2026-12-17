import type { MoreSeed } from "./types";

/** Italy, second pass (Dec 16, 2026): deeper main cities, plus Puglia, Matera, Taormina, Lucca, Turin, Lake Garda. */
export const italyMore: MoreSeed = {
  experiences: [
    // Rome
    { category: "cultural", name: "Pantheon & Trevi Fountain Walk", city: "Rome", lat: 41.8986, lng: 12.4769, cost: 5, hours: 2.5, pop: 9.4, desc: "The 2,000-year-old dome, then Piazza Navona and a coin into the Trevi." },
    { category: "cultural", name: "Capitoline Museums", city: "Rome", lat: 41.8930, lng: 12.4828, cost: 18, hours: 2.5, pop: 8.4, desc: "The world's oldest public museum, with the bronze she-wolf and a Forum view terrace." },
    { category: "scenic", name: "Appian Way by Bike", city: "Rome", lat: 41.8580, lng: 12.5160, cost: 30, hours: 4, pop: 8.5, desc: "Cycle the ancient road past aqueducts, tombs and the catacombs of San Callisto." },
    { category: "food", name: "Testaccio Market & Roman Classics", city: "Rome", lat: 41.8774, lng: 12.4753, cost: 45, hours: 3, pop: 8.6, desc: "Cacio e pepe, supplì and carbonara where Roman offal cooking was born." },
    { category: "food", name: "Roman Trattoria Dinner in Monti", city: "Rome", lat: 41.8955, lng: 12.4925, cost: 45, hours: 2, pop: 8.5, desc: "Amatriciana and a carafe of Frascati in the ivy-draped lanes of Monti." },
    { category: "photography", name: "Gianicolo Hill at Sunset", city: "Rome", lat: 41.8915, lng: 12.4613, cost: 0, hours: 1.5, pop: 8.3, desc: "The best free panorama of Rome's domes as the light turns gold." },
    { category: "cultural", name: "Ostia Antica", city: "Rome", lat: 41.7555, lng: 12.2920, cost: 20, hours: 4, pop: 8.0, desc: "Ancient Rome's port: mosaics, bakeries and a theatre, without the crowds of Pompeii." },
    { category: "city", name: "Jewish Ghetto & Campo de' Fiori", city: "Rome", lat: 41.8925, lng: 12.4770, cost: 10, hours: 2, pop: 8.2, desc: "Fried artichokes in the Ghetto, then the morning market at Campo de' Fiori." },
    // Florence
    { category: "cultural", name: "Duomo & Brunelleschi's Dome Climb", city: "Florence", lat: 43.7731, lng: 11.2560, cost: 32, hours: 2.5, pop: 9.4, desc: "463 steps up inside the dome to a view over the red rooftops." },
    { category: "cultural", name: "Accademia Gallery & David", city: "Florence", lat: 43.7768, lng: 11.2588, cost: 20, hours: 1.5, pop: 9.2, desc: "Michelangelo's David and the unfinished Prisoners." },
    { category: "city", name: "Ponte Vecchio & Oltrarno Artisans", city: "Florence", lat: 43.7680, lng: 11.2531, cost: 0, hours: 2.5, pop: 8.8, desc: "Goldsmiths on the old bridge, then leather and paper workshops across the river." },
    { category: "photography", name: "Piazzale Michelangelo Sunset", city: "Florence", lat: 43.7629, lng: 11.2650, cost: 0, hours: 1.5, pop: 9.0, desc: "Florence's postcard view, best as the Duomo glows at dusk." },
    { category: "food", name: "Mercato Centrale & Lampredotto", city: "Florence", lat: 43.7765, lng: 11.2534, cost: 25, hours: 2, pop: 8.5, desc: "Tuscan produce downstairs, street-food stalls upstairs, tripe sandwich optional." },
    { category: "food", name: "Bistecca alla Fiorentina Dinner", city: "Florence", lat: 43.7700, lng: 11.2500, cost: 65, hours: 2, pop: 8.7, desc: "A thick-cut T-bone, grilled rare, with Chianti in a classic trattoria." },
    { category: "scenic", name: "Pitti Palace & Boboli Gardens", city: "Florence", lat: 43.7652, lng: 11.2500, cost: 25, hours: 3, pop: 8.4, desc: "Medici state rooms and a terraced Renaissance garden with grottoes." },
    // Venice
    { category: "cultural", name: "Doge's Palace & Bridge of Sighs", city: "Venice", lat: 45.4337, lng: 12.3404, cost: 32, hours: 2.5, pop: 9.2, desc: "Gothic halls of the Republic, then across to the prisons." },
    { category: "photography", name: "Burano & Murano by Vaporetto", city: "Venice", lat: 45.4853, lng: 12.4166, cost: 25, hours: 5, pop: 9.0, desc: "Glass furnaces on Murano and the rainbow fishermen's houses of Burano." },
    { category: "food", name: "Cicchetti Crawl by the Rialto", city: "Venice", lat: 45.4380, lng: 12.3358, cost: 35, hours: 2.5, pop: 8.8, desc: "Small bites and an ombra of wine in the bàcari around the market." },
    { category: "scenic", name: "Grand Canal Vaporetto at Dusk", city: "Venice", lat: 45.4408, lng: 12.3155, cost: 10, hours: 1, pop: 8.6, desc: "Line 1 from Piazzale Roma to San Marco past every palazzo, as lights come on." },
    { category: "cultural", name: "Peggy Guggenheim Collection", city: "Venice", lat: 45.4307, lng: 12.3315, cost: 18, hours: 2, pop: 8.3, desc: "Pollock, Magritte and Calder in a canal-side palazzo." },
    // Naples
    { category: "city", name: "Spaccanapoli & Naples Underground", city: "Naples", lat: 40.8506, lng: 14.2556, cost: 15, hours: 3, pop: 8.6, desc: "The street that splits the old town, then Greek cisterns 40 m below it." },
    { category: "cultural", name: "Naples Archaeological Museum", city: "Naples", lat: 40.8536, lng: 14.2505, cost: 22, hours: 2.5, pop: 8.4, desc: "The frescoes and mosaics taken from Pompeii and Herculaneum." },
    { category: "hike", name: "Mount Vesuvius Crater Walk", city: "Naples", lat: 40.8213, lng: 14.4261, cost: 25, hours: 4, pop: 8.5, desc: "Walk the rim of the volcano that buried Pompeii, with the bay below." },
    { category: "cultural", name: "Herculaneum", city: "Naples", lat: 40.8059, lng: 14.3477, cost: 18, hours: 3, pop: 8.5, desc: "Smaller and better preserved than Pompeii, with wooden beams still in place." },
    // Amalfi Coast
    { category: "scenic", name: "Ravello Villas & Gardens", city: "Amalfi", lat: 40.6492, lng: 14.6115, cost: 12, hours: 3, pop: 8.7, desc: "Villa Rufolo and Villa Cimbrone's Terrace of Infinity above the sea." },
    { category: "swimming", name: "Amalfi Coast Boat Day", city: "Amalfi", lat: 40.6340, lng: 14.6027, cost: 90, hours: 6, pop: 9.0, desc: "Grottoes, swim stops and lunch from the water, the way the coast is best seen." },
    { category: "food", name: "Lemon Grove Lunch & Limoncello", city: "Amalfi", lat: 40.6265, lng: 14.3757, cost: 50, hours: 3, pop: 8.2, desc: "A family lemon farm near Sorrento, with cooking and a limoncello tasting." },
    { category: "food", name: "Seafood Dinner in Positano", city: "Amalfi", lat: 40.6281, lng: 14.4850, cost: 75, hours: 2, pop: 8.5, desc: "Spaghetti alle vongole on a terrace above the pastel cliff town." },
    // Milan
    { category: "photography", name: "Duomo Rooftop Terraces", city: "Milan", lat: 45.4642, lng: 9.1916, cost: 20, hours: 1.5, pop: 9.0, desc: "Walk among the spires of the Gothic cathedral, Alps visible on clear days." },
    { category: "cultural", name: "Brera Art District & Pinacoteca", city: "Milan", lat: 45.4719, lng: 9.1881, cost: 15, hours: 2.5, pop: 8.2, desc: "Raphael and Caravaggio, then the boutiques and cafés of Brera." },
    { category: "city", name: "Galleria & Fashion Quadrilateral", city: "Milan", lat: 45.4659, lng: 9.1900, cost: 0, hours: 2, pop: 8.3, desc: "The glass-roofed arcade and the designer streets around Via Montenapoleone." },
    // Bologna
    { category: "food", name: "Bologna Market & Mortadella Tour", city: "Bologna", lat: 44.4936, lng: 11.3443, cost: 70, hours: 3, pop: 8.6, desc: "The Quadrilatero's delis: Parmigiano, mortadella, tortellini in brodo." },
    { category: "city", name: "Porticoes & Asinelli Tower", city: "Bologna", lat: 44.4943, lng: 11.3469, cost: 5, hours: 2.5, pop: 8.2, desc: "Kilometres of arcades and a medieval tower above the red city." },
    { category: "food", name: "Modena Balsamic & Parmigiano Farms", city: "Bologna", lat: 44.6471, lng: 10.9252, cost: 110, hours: 6, pop: 8.5, desc: "A day trip to a cheese dairy at dawn and a traditional balsamic attic." },
    // Cinque Terre
    { category: "swimming", name: "Vernazza Harbour Swim", city: "Cinque Terre", lat: 44.1350, lng: 9.6845, cost: 0, hours: 2.5, pop: 8.6, desc: "Swim off the rocks of the prettiest harbour of the five villages." },
    { category: "photography", name: "Manarola Sunset View", city: "Cinque Terre", lat: 44.1065, lng: 9.7280, cost: 0, hours: 1.5, pop: 8.9, desc: "The classic view of stacked houses over the sea from Punta Bonfiglio." },
    { category: "food", name: "Pesto Class & Ligurian Dinner", city: "Cinque Terre", lat: 44.1460, lng: 9.6540, cost: 70, hours: 3, pop: 8.1, desc: "Pound basil in a mortar, then trofie al pesto with local white wine." },
    // Sicily
    { category: "cultural", name: "Monreale Cathedral Mosaics", city: "Palermo", lat: 38.0819, lng: 13.2925, cost: 10, hours: 2.5, pop: 8.4, desc: "Acres of golden Byzantine mosaics in the hills above Palermo." },
    { category: "beach", name: "Cefalù Old Town & Beach", city: "Palermo", lat: 38.0389, lng: 14.0225, cost: 5, hours: 5, pop: 8.5, desc: "A Norman cathedral above a sandy beach, an easy train ride east." },
    { category: "cultural", name: "Taormina Greek Theatre", city: "Taormina", lat: 37.8524, lng: 15.2920, cost: 15, hours: 2, pop: 9.0, desc: "An ancient theatre framed by the sea and smoking Etna." },
    { category: "adventure", name: "Mount Etna Craters Excursion", city: "Taormina", lat: 37.7000, lng: 15.0000, cost: 80, hours: 6, pop: 8.7, desc: "Jeep and walk to recent craters and lava caves on Europe's tallest active volcano." },
    { category: "swimming", name: "Isola Bella Swim", city: "Taormina", lat: 37.8496, lng: 15.3017, cost: 5, hours: 3, pop: 8.3, desc: "A pebble cove and tiny nature-reserve island below Taormina." },
    { category: "food", name: "Granita & Cannoli in Taormina", city: "Taormina", lat: 37.8516, lng: 15.2853, cost: 15, hours: 1.5, pop: 8.0, desc: "Almond granita with brioche on Corso Umberto, Sicily's best snack." },
    // Puglia and Basilicata
    { category: "cultural", name: "Matera Sassi Cave Dwellings", city: "Matera", lat: 40.6664, lng: 16.6110, cost: 20, hours: 3, pop: 9.0, desc: "One of the oldest inhabited towns on earth, carved into a ravine." },
    { category: "photography", name: "Matera at Night", city: "Matera", lat: 40.6650, lng: 16.6100, cost: 0, hours: 1.5, pop: 8.5, desc: "The Sassi lit up like a nativity scene, seen from the cathedral terrace." },
    { category: "cultural", name: "Alberobello Trulli", city: "Alberobello", lat: 40.7836, lng: 17.2382, cost: 0, hours: 2.5, pop: 8.7, desc: "A whole town of whitewashed cone-roofed stone houses." },
    { category: "city", name: "Lecce Baroque Old Town", city: "Lecce", lat: 40.3529, lng: 18.1743, cost: 10, hours: 3, pop: 8.4, desc: "Honey-coloured churches so ornate the style is named after the city." },
    { category: "food", name: "Puglian Orecchiette & Burrata Lunch", city: "Lecce", lat: 40.3515, lng: 18.1700, cost: 35, hours: 2, pop: 8.2, desc: "Handmade pasta with turnip tops and burrata fresh that morning." },
    { category: "swimming", name: "Polignano a Mare Cliff Cove", city: "Polignano a Mare", lat: 40.9958, lng: 17.2200, cost: 0, hours: 3, pop: 8.7, desc: "Lama Monachile, a pebble cove between cliffs topped by the old town." },
    // Tuscany
    { category: "city", name: "Lucca City Walls by Bike", city: "Lucca", lat: 43.8430, lng: 10.5050, cost: 8, hours: 2.5, pop: 8.4, desc: "Ride the tree-lined Renaissance ramparts around the whole town." },
    { category: "cultural", name: "Leaning Tower Climb", city: "Pisa", lat: 43.7230, lng: 10.3966, cost: 25, hours: 1.5, pop: 8.8, desc: "Climb the tilting tower on the Field of Miracles." },
    { category: "city", name: "San Gimignano Towers", city: "San Gimignano", lat: 43.4677, lng: 11.0436, cost: 10, hours: 3, pop: 8.5, desc: "A medieval Manhattan of stone towers, with award-winning gelato." },
    { category: "food", name: "Montepulciano Wine Cellars", city: "Montepulciano", lat: 43.0920, lng: 11.7800, cost: 30, hours: 3, pop: 8.3, desc: "Vino Nobile tasted in cellars carved under a hilltop town." },
    { category: "photography", name: "Siena Piazza del Campo & Duomo", city: "Siena", lat: 43.3186, lng: 11.3317, cost: 15, hours: 3, pop: 8.9, desc: "The shell-shaped square of the Palio and a zebra-striped cathedral." },
    // North
    { category: "cultural", name: "Egyptian Museum of Turin", city: "Turin", lat: 45.0684, lng: 7.6843, cost: 20, hours: 3, pop: 8.4, desc: "The largest collection of Egyptian antiquities outside Cairo." },
    { category: "food", name: "Turin Café & Bicerin", city: "Turin", lat: 45.0770, lng: 7.6810, cost: 15, hours: 1.5, pop: 8.0, desc: "Layered chocolate, coffee and cream in the café that invented it." },
    { category: "swimming", name: "Sirmione & Lake Garda", city: "Sirmione", lat: 45.4970, lng: 10.6060, cost: 10, hours: 4, pop: 8.4, desc: "A castle on a peninsula, Roman villa ruins and swims in the lake." },
    { category: "scenic", name: "Bellagio & Varenna Ferry Hop", city: "Como", lat: 45.9870, lng: 9.2610, cost: 20, hours: 4, pop: 8.7, desc: "Ferry between the lake's prettiest villages and their gardens." },
    { category: "food", name: "Verona Amarone & Valpolicella", city: "Verona", lat: 45.5300, lng: 10.9200, cost: 55, hours: 4, pop: 8.1, desc: "Dried-grape reds tasted in the hills above Juliet's city." },
    { category: "city", name: "Juliet's House & Piazza delle Erbe", city: "Verona", lat: 45.4419, lng: 10.9988, cost: 6, hours: 2, pop: 8.2, desc: "The famous balcony, a market square and Roman streets." },
    { category: "hike", name: "Seceda Ridge Walk", city: "Dolomites", lat: 46.6000, lng: 11.7250, cost: 40, hours: 5, pop: 8.8, desc: "Cable car to a jagged green ridgeline, one of the Alps' great views." },
  ],
  details: {
    "Accademia Gallery & David": { booking: { aheadDays: 14, url: "https://www.galleriaaccademiafirenze.it", notes: "Timed tickets. Queues without one are long." } },
    "Duomo & Brunelleschi's Dome Climb": { booking: { aheadDays: 14, url: "https://duomo.firenze.it", notes: "Dome climbs are timed and sell out in season." } },
    "Doge's Palace & Bridge of Sighs": { booking: { aheadDays: 7, notes: "Book a timed slot. Secret Itineraries tours sell out." } },
    "Leaning Tower Climb": { booking: { aheadDays: 7, url: "https://www.opapisa.it", notes: "Climbs are timed in small groups." } },
    "Duomo Rooftop Terraces": { booking: { aheadDays: 3, notes: "Timed entry. Lift tickets cost more but save the stairs." } },
    "Mount Vesuvius Crater Walk": { booking: { aheadDays: 2, notes: "Online timed tickets are required for the crater path." } },
    "Amalfi Coast Boat Day": { booking: { aheadDays: 7, notes: "Small-group boats from Amalfi or Positano fill in summer." } },
    "Seafood Dinner in Positano": { addTags: ["romantic"] },
    "Manarola Sunset View": { addTags: ["romantic", "photogenic"] },
    "Matera at Night": { addTags: ["photogenic"] },
    "Gianicolo Hill at Sunset": { addTags: ["romantic", "hidden-gem"] },
  },
};
