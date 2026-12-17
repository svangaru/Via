# Via

An AI travel planner. Pick up to five countries on a 3D globe, set what you care about (food, culture, nature, nightlife, pace, budget…), and get a day-by-day itinerary built from a curated database of places.

**Live:** https://via-planner.vercel.app

## How it works

1. **Choose:** countries on the globe, dates, arrival and departure airports, and preference sliders (0–10).
2. **Plan:** a deterministic route-and-timing planner scores every place for your trip. It picks which cities to stay in, in what order and for how many nights, then fills each day's morning, afternoon and evening around flights, travel time and your pace.
3. **Write:** Claude (Sonnet) turns that plan into the finished itinerary, with descriptions, tips and booking notes. It works only from the database's places and any live events. If Claude is unavailable, the planner's own itinerary is used.
4. **Adjust:** redo any single day (Claude Haiku), save trips and share them.

## Coverage

10 live countries, each with about 90 curated places across 17–31 cities, plus typical length of stay, booking details and time zones:

Italy · France · Spain · Portugal · Greece · Türkiye · Japan · Thailand · Mexico · Brazil

## Stack

- **Web:** Next.js 14 (App Router), TypeScript, Tailwind, Framer Motion
- **Maps:** react-globe.gl (three.js) and Mapbox GL JS
- **Data:** Postgres on Supabase with Prisma; Supabase Auth (Google) with row-level security
- **AI:** Anthropic API, server-side only, with structured output validated by Zod
- **Infra:** Vercel, Upstash Redis (caching and rate limits)
- **Tests:** Vitest

Cost controls are built in: per-user daily limits, token caps, prompt caching, cached itineraries, and a per-user usage audit of every model call.

## Repo layout

```
apps/web               Next.js site, API routes, server-side orchestration
packages/core          pure domain logic: types, constants, itinerary schema, prompt, city stay data
packages/db            Prisma schema, migrations, seed data, DB access
packages/ml            place scoring and the route-and-timing planner (pure, no I/O)
packages/integrations  Claude engine, pricing, usage audit, Redis, rate limits, caches
packages/config        shared tsconfig
```

## Running locally

Requires Node 20+ and pnpm 10.

```bash
pnpm install
cp .env.example .env    # fill in Supabase, Anthropic, Upstash and Mapbox values
pnpm db:deploy          # apply migrations
pnpm db:seed            # countries, places, events
pnpm dev                # http://localhost:3000
```

Set `GENERATION_ENGINE=mock` to plan trips without calling Claude.

```bash
pnpm test        # unit tests, all packages
pnpm typecheck
pnpm lint
```

## Docs

- [Build plan and progress](docs/build-plan.md)
- [How the trip planner works](docs/trip-planner.md)
- [Accounts, environment and deploy](docs/setup.md)
- [Adding a country](docs/add-country-runbook.md)

## Roadmap

Next: live events, weather and opening hours. After that: group trips, wish lists, quick one-day plans, community trips, learning from usage, and trip modes (relaxing, cultural, photography and more). See the [build plan](docs/build-plan.md).
