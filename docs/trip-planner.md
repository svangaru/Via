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
