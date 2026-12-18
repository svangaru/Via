# Trip planner

How Via turns a trip request into an itinerary (Phase 3). Replaces the earlier
rules → embeddings → Claude cascade design.

## Flow

1. **Grounding.** Every curated place for the trip's countries
   (`country_experiences`, cached per country in Redis) plus events that overlap
   the dates.
2. **Scoring** (`packages/ml/src/scoring.ts`). Each place gets 0–100 for this
   trip: the slider for its category, popularity, season, cost against budget
   sensitivity, and the discovery slider. Places that don't suit kids or
   mobility needs are dropped.
3. **Route** (`packages/ml/src/planner.ts`). Places are grouped into cities.
   Every route of 1–6 bases drawn from the top 8 cities, in every order, is
   simulated: days are shared out by what each extra day would add, then
   travel time, moves, and stays shorter or longer than the city's usual stay
   (`packages/core/src/stays.ts`) are subtracted. The best-scoring route wins.
4. **Days.** Each day's morning, afternoon and evening are filled from the
   arrival and departure times, travel legs, pace and each place's best time
   of day. Long places take the afternoon too; day trips go in the morning.
5. **Writing.** Live: Claude Sonnet 5.5 writes the itinerary from the plan
   (`packages/integrations/src/claude-engine.ts`); it keeps the route and may
   swap a place for another in the same city. Mock, or if Claude fails: the
   planner renders the itinerary itself (`planToItinerary`).

Day redos use Claude Haiku 5.5 with the trip outline, falling back to the mock
engine.

## Cost

- Prompt: static instructions and the country catalog are cached system
  blocks; the trip and plan go in the user message.
- Output budget scales with trip length (about 900 tokens a day, capped).
- Per-user daily caps and the usage audit are described in `docs/setup.md`.

## Tuning

All weights live in `planner.ts` (`PLANNER_TUNING`, `MOVE_COST`,
`travelWeight`), `scoring.ts` and `stays.ts`. Change them together with
`packages/ml/src/planner.test.ts`, and compare routes on real data before and
after. The biggest quality lever is seed depth: cities with only one to three
curated places produce odd routes.

## Decisions log

Every tuning choice in the trip planner and cost path, why it was made, and where to change it. Record new decisions here. Code: `packages/ml/src/scoring.ts`, `packages/ml/src/planner.ts` (`PLANNER_TUNING`, `MOVE_COST`, `travelWeight`), `packages/core/src/stays.ts`, `packages/integrations/src/{claude-engine,guardrails,cache,pricing}.ts`.

**It's optimization, not ML (yet).** The planner is deterministic scoring + search; nothing is learned from data. Real ML (learning weights from saves, edits, redos) is Phase 9 and needs usage data first. The audit tables written now are that data.

**Place scoring** (`scorePlace`, 0–100):
- Preference 0–50 from the slider mapped to the place's category (`CATEGORY_TO_PREF`); popularity 0–25 (DB 0–10 × 2.5); in season +15.
- Cost penalty up to 40: `minCost/10 × min(40, cost/200 × 40)`.
- Discovery +8: hidden-gem / local-favorite when the discovery slider ≥ 7; iconic when ≤ 3.
- Slider at 0 → score × 0.2 (kept only as a last resort, not removed). Out of season → × 0.4 (also kept).
- Hard filters (dropped): kid_friendly = false when the group type mentions kids or family; strenuous or wheelchair = false when mobility needs are set.

**Cities and route search:**
- Places grouped by country + city name; city value = best places' scores, discounted after the first three.
- Exhaustive search: 1–6 bases, subsets of the top 8 candidate cities, every order; start city first, fixed end city last; under 200 ms per plan on real data.
- Route score = value of the days allocated − travel hours × `travelWeight` − moves × `MOVE_COST` (25) − short-stay − long-stay − day-trip-base penalties.
- `travelWeight = 14 + (10 − pace) × 1.2` points per hour (a good place is 60–80 points): relaxed travelers mind travel more.
- Return trips: the final stop back at the start counts no places (they were counted on day one) and gets 2 days when the flight home is in the morning or the trip back is over 3 h, so nobody crosses the country and flies out the same day.

**Stays** (`packages/core/src/stays.ts`, researched Dec 16, 2026): per-city typical / minimum days and a day-trip flag for every seeded city in the 10 countries, from guidebook itineraries (Rough Guides, Lonely Planet, Rick Steves, KimKim, JNTO) cross-checked with official average nights (ISTAT, INE Spain, INE Portugal). Official averages (2–4 nights) include business and single-city trips, so they're a floor, not the target.
- Usual stay = typical, +1 if pace ≤ 3, −1 if pace ≥ 7, never below min. Cities with no data: 4 / 3 / 2 by pace.
- `shortStay` 30 points per day below the usual stay; `longStay` 12 per day past it, doubled past 2× (changed Dec 16: it used to start only at 2×, which let Siena get 2 nights and Rome take a whole 12-day trip).
- `dayTripBase` 60 for sleeping in a day-trip place (Versailles, Sintra, Nara, Ayutthaya…) unless the trip starts there.
- Places seen on days past a city's usual stay count × 0.6 per extra day (0.6, 0.36…; `overstayPlaceFactor`, added Dec 17 after the third data pass: with 12–20 places in big cities Istanbul took all 10 days, Tokyo 7, Lisbon 7). After: Istanbul 5 → Göreme 3 → Istanbul 2; Tokyo 4 → Kyoto 4 → Tokyo 2; Lisbon 3 → Lagos 3 → Faro 2.
- Free time inside a city's usual stay is worth the full `freeDay` (30) per open day; past it, it decays 1/2, 1/3… (changed Dec 16 from decaying from day one: with thin data an extra day in Lisbon was worth ~0, so any new town won).
- Nearby places (≤ 120 km, cities that aren't bases): up to 2 join a base's pool at × 0.85 as morning day trips.

**Travel legs** (`estimateLeg`): road/rail distance = straight line × 1.25. Door-to-door hours: flight 2.5 + km/700, train 0.5 + km/110, ferry 1 + km/35, bus 0.5 + km/70, car km/75; +1 h across a border. Ground mode = the country's usual mode (`COUNTRY_FLAVOR.transportMode`; "domestic flight" countries use bus or car on the ground). Fly when the ground trip is over 6 h, at least 400 km, flying is faster, and flight aversion < 7 (changed Dec 16 from "over 750 km": Istanbul→Cappadocia came out as a 10.6 h bus and trips never left Istanbul). Leg costs: flight $60 + $0.08/km, train $0.12/km, ferry $15 + $0.15/km, bus $0.07/km, car $0.15/km.

**Days and slots:**
- Arrival day: morning landing → afternoon + evening free; afternoon → evening; evening or late → nothing. Departure day: afternoon flight → morning; evening → morning + afternoon; morning → nothing; after the flight only "On your way home".
- Travel days: leg ≤ 3 h → afternoon + evening; ≤ 6 h → evening; longer → nothing.
- Full days: pace ≤ 3 → morning + evening (afternoon free), otherwise all three. Arrival and departure days are "light": no day trips, nothing over 3 h.
- Evenings only take evening-suited places; nightlife never in daytime; places ≥ 5 h go in the morning and take the afternoon; day trips (> 25 km from base) morning only. Within a day, distance from the first place costs 0.5 points/km (0.15 for day trips), so days stay in one part of town.
- Days are shared among stops one at a time to the biggest marginal gain, counted by slot capacity.

**Claude and cost:**
- Full trips on Sonnet 5.5 ($2 / $10 per MTok), thinking off via `between_tools` (Sonnet 5.5 rejects `disabled`). Day redos on Haiku 5.5 ($0.10 / $0.50), thinking `disabled`. The plan has already done the reasoning, and thinking tokens would eat the output budget.
- Output budget = 1000 + 900 × days, capped at 16000 (full) / 2000 (day). Streaming. Claude abandoned at 240 s (route `maxDuration` 300 s); then the planner's itinerary is used.
- Prompt: system block 1 = static instructions, block 2 = the country catalog sorted by country/city/name, both `cache_control` (5-min cache, ≥ 512-token prefix). User message = trip, sliders, plan, events, validation error on retry. Catalog reuse makes day redos and repeat runs cheap.
- Claude may swap a planned place for another catalog place in the same city, and must keep route, cities and travel days. One Zod retry, then fallback; `refusal` → fallback; `max_tokens` → retry asking for shorter tips.
- Caps: 5 full trips and 20 day redos per user per UTC day (Upstash fixed window, in-memory fallback). Trips over 21 days skip Claude.
- Caches: country catalog in Redis 1 h sliding, rebuilt after 6 h; itineraries by sha256(model + prompt) for 7 days, only when the trip has no itinerary yet (a "regenerate" should be fresh).
- Costs in micro-dollars from `pricing.ts` at call time (Haiku's > 100K-token rate handled; unknown models priced as Sonnet). `api_usage` is the spend source of truth (it includes failed attempts); `generation_logs` says what produced each result.

**Saving and timing (Dec 17, 2026):** `persistItinerary` writes the itinerary, days and place/event links as four bulk inserts with ids made in code (a 16-day trip took ~65 sequential queries and blew Prisma's 5 s interactive-transaction timeout: "Transaction not found"). `generation_logs.latencyMs` = whole request (start → saved, incl. failures and rate limits); Claude's per-call time is `api_usage.latencyMs`. A planner fallback stores `[planner fallback] <reason>` in `itineraries.raw_response`; validation failures are logged as `[claude] … unusable`. A 16-day Sonnet trip is ~45 s per call (~8k output tokens), so one Zod retry roughly doubles it.

**Seed depth (Dec 16, 2026, second and third passes):** every country has ~90 places; main cities have 12–20 (Rome 12, Paris 14, Istanbul 16, Tokyo 13, Rio 12…), so a city's usual stay can be filled with real places. Place names must be unique across all countries (itineraries match places by name). A city's map point is the average of its places, so places far from town get their own city (e.g. Matsumoto, Nagano, Giverny) rather than skewing it.

**Known weak spots (re-checked Dec 17, 2026 on ~874 places):** Greek islands zigzag (Athens → Rhodes → Milos → Corfu; no ferry graph); ES+PT 14d loops Madrid → Lisbon → Porto → Barcelona → Madrid (16.5 h travel); Paris → Italy now includes Florence. Next options: a ferry/flight graph for Greece and Thailand islands; a travel-hours cap for multi-country trips.

**Group budget level (Dec 18, 2026):** four levels in USD per person per day, the wizard's unit: Budget $80, Moderate $150, Comfortable $250, Luxury $450 (`packages/core/src/budget-level.ts`). Each member picks the most they're comfortable spending; the group can afford the lowest pick (shown without saying whose). The organizer's pick (`trips.budgetLevel`) wins, else the affordable level, and `trip_preferences.budgetPerDayUsd` follows it. A daily budget changed in the planner on a group trip becomes the organizer's level (`levelForDaily`: halfway between levels).

**Weather swaps and book-by on shared trips (Dec 18, 2026):** everyone on the trip sees a swap; editors and the owner answer. "Keep plan" keeps the place in that slot for everyone, even if a different indoor place would later be suggested (`withoutKept` matches day, slot and place). Book-by reminders show when the book-by date is within 14 days, or past while the day is still ahead; "today" is in the trip's first day's zone.

**Confirmed trips and background work (Dec 18, 2026, phase 5.7):** "Use this plan" sets `trips.status = confirmed` (who and when in `confirmedBy`/`confirmedAt`); the active plan is the current version, which every edit and version switch moves, so there is no separate pointer. Regenerating the whole trip goes back to `planning` (the group didn't agree to the new plan). Each confirm, undo and switch is a `plan_confirmations` row with the pick it came from (phase 9), which also feeds the group activity feed. Only confirmed trips get the daily forecast refresh, book-by reminders and saved backups (written onto the active version's days at confirm, then carried forward by edits); unconfirmed trips keep the weather notes they were planned with.

**Instant plans (Dec 18, 2026, phase 5.7):** on a pick with live Claude and no cache hit, the planner's `planToItinerary` is saved at once as the current version with `itineraries.writingSince` set, the client goes to the trip, and Claude keeps writing in `waitUntil` (within the route's 300 s). The text then replaces the draft in place (same itinerary id and day rows, not a new version); `mergeWrittenDays` keeps the draft's days and places (a slot where Claude put another place keeps the planner's; days that don't line up keep the whole draft). If Claude fails, the draft just stops "writing". Edits, confirming and new picks get 409 while writing; a marker older than 6 minutes counts as finished. Still one full trip per pick for the rate limit.
