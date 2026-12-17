# Via build plan

Built from *WanderPlan build checklist* (Dec 15, 2026) and the current code.
Decisions (Dec 16, 2026):
- pnpm monorepo (layout below); ML lives in `packages/ml`
- Supabase Auth with Row Level Security (RLS), replacing NextAuth
- Sliders 0–10, default 5 (0 = leave the category out)
- All 10 seeded countries stay live, all at Italy's depth (~90 places each since Dec 16, 2026). Brazil replaced the United States (Dec 16, 2026)
- Claude Sonnet 5.5 for full itineraries; Claude Haiku 5.5 for single-day swaps and link parsing
- Frontend redesign right after Phases 0–1, before feature work
- One branch per phase; try it on the Vercel preview URL, then merge into `main`

Each phase ends with something deployable. Items marked **(you)** need an
account, key or console setting that only you can do.

---

## Phase 0 — Monorepo restructure ✅

No behaviour change; the site works the same.

```
Via/
├── apps/
│   └── web/                 Next.js site: pages, components, API routes
│       └── src/server/      server-only glue: auth, sessions, generate/regenerate
├── packages/
│   ├── core/                pure logic: types, constants, dates, itinerary schema,
│   │                        prompt, mock engine, request schemas
│   ├── db/                  Prisma schema, migrations, seed, client, DB access
│   ├── ml/                  place scoring + route-and-timing planner (no network, no DB)
│   ├── integrations/        Claude, pricing, usage audit, Upstash Redis, rate limits, caches
│   └── config/              shared tsconfig
├── docs/                    SPEC, setup, build plan, prototype, runbooks
├── package.json             workspace root; scripts fan out with `pnpm -r`
├── pnpm-workspace.yaml
└── .env.example             one .env at the root serves every package
```

Dependency direction: `core` ← `ml`, `core` ← `db` ← `integrations`, all ← `apps/web`.
`core` and `ml` never import Next.js, a database client or a network client.

- [x] pnpm workspaces; root scripts (`dev`, `build`, `test`, `lint`, `typecheck`, `db:*`) work from the root
- [x] Code moved into packages; imports use `@via/core/…`, `@via/db/…`, `@via/ml/…`, `@via/integrations/…`
- [x] Typecheck, lint, all 53 tests, production build and a local smoke test pass
- [x] Vercel: set Root Directory to `apps/web` **(you)**
- Later: `apps/ios` (iPhone app); optional `ml/` folder for Python offline evaluation; Turborepo if builds get slow

## Phase 1 — Supabase Auth + RLS (replaces NextAuth) ✅

- [x] Supabase Auth with Google; remove NextAuth, its tables and `NEXTAUTH_*` env vars
- [x] `users` profile row linked to `auth.users` (triggers on sign-up, sign-in, delete)
- [x] RLS on every table (incl. partitions and `_prisma_migrations`), so Supabase's API, Realtime and the future iPhone app only see what policies allow. The web server keeps using Prisma (table owner, bypasses RLS) and checks access in code; moving its queries under RLS is a later option
- [x] RLS policies: trips and children readable by collaborators, editable by owner/editor, viewer read-only; share links stay server-side
- [x] Middleware refreshes the session; `/plan`, `/trip/*`, `/globe` redirect to sign-in
- [x] **(you)** Supabase → Authentication → Google: paste the Google client ID/secret; add Supabase's callback URL to the Google OAuth client

## Redesign (between Phase 1 and Phase 2) ✅

- [x] New visual design for landing, globe, wizard, trip view, sign-in and share page (ink, graphite, linen, sand, one emerald accent; Inter Tight + JetBrains Mono)
- [x] Shared UI components in `apps/web` (`components/ui/primitives.tsx`, `SiteHeader.tsx`) so later screens (votes, wish lists, quick plans) reuse them
- [x] Google Identity Services sign-in (`signInWithIdToken`) so Google's consent screen shows the site's domain

## Phase 2 — Data model ✅

Migration `20261217120000_phase2_data_model`; seed details in `packages/db/prisma/seed/lib/{enrich,details}.ts`.

- [x] Enums: `setting`, `price_level` (under $15 · $15–50 · $50–120 · over $120 per person), `group_fit`, `effort`, `time_of_day`
- [x] Columns on experiences: `duration_hours` (already there), `kid_friendly`, `wheelchair_accessible` (null = unknown), `dietary_options[]`, `best_months[]`
- [x] `tags` + `experience_tags` for vibe tags (romantic, hidden gem, iconic, photogenic, local favorite)
- [x] Booking: `requires_booking`, `book_ahead_days`, `booking_url`, `booking_notes`, `last_verified_at` (existing `lastVerified`); hard-to-book places seeded first (Last Supper, Borghese and Vatican added; Uffizi, Colosseum, Alhambra, Sagrada Família and others filled in)
- [x] Time: `timezone` (IANA) on countries, places, events and itinerary days; events get optional `startsAt`/`endsAt` timestamptz; date columns stay for range queries
- [x] `google_place_id` column on every experience (values come from Google Places in Phase 4; none invented)
- [x] Sliders → `smallint` 0–10, check constraint, default 5 (existing rows divided by 10; scoring, mock engine, prompt and validation converted; old wizard session state rescaled on load)
- [x] Backfill tags for all 10 countries (rule-based defaults plus hand-written details, Italy deepest)
- [x] Frontend: local time zone label and event times in the venue's zone; "book by" date and official ticket link on each day
- [x] Seed upserts experiences by name so ids stay stable (saved itinerary days link to them)
- [ ] **(you)** Spot-check booking notes and links before relying on them (Brazil entries included); set `lastVerified` once checked

## Phase 3 — Cost guardrails and caching (shipped; production check left)

Status (Dec 16, 2026): built on branch `phase-3-cost-guardrails`, migration applied to the shared DB, and `main` fast-forwarded to it (7c7b559), so it is deploying to production. Vercel env updated. Left: a check of `/admin/usage` after a live trip in production. The third data pass (5b5edbc) and this plan update are on `main` too.

First, while the data model is still fresh (groundwork for Phase 10, no UI yet):
- [x] Migration: `trip_mode` enum on `trips` (default `default`; values for all nine modes)
- [x] `trip_mode_answers` table: `trip_id`, `user_id`, `mode`, `answers` (JSON); keyed by user so group modes need no migration later; RLS like other trip children
- [x] `modes` on experiences, backfilled from existing tags and categories (photography → photography, beach/wellness → relaxing, and so on); the seed derives them too

Route-and-timing planner (`packages/ml/src/planner.ts`, see `docs/trip-planner.md`):
- [x] Score places for the trip; pick cities, order and nights per city by searching every route; fill each day's slots by arrival/departure time, travel, pace and time of day
- [x] Typical stay and day-trip flag for every seeded city (`packages/core/src/stays.ts`)
- [x] Sonnet writes the trip from the plan; the planner's own itinerary is the fallback and the mock engine. The old rules/embeddings/polish cascade is removed
- [x] Record what produced each trip (`itineraries.generationSource`: claude / planner / cache / mock); `modelVersion` names a model only when Claude wrote it

Cost guardrails, audit and caching:
- [x] `api_usage` table (one row per paid call, `cost_usd_micros`, cache tokens, latency, index on `(user_id, created_at)`); `generation_logs` kept as the per-request audit (source, status incl. rate-limited, cost)
- [x] Price table per model; cost computed at write time; views `user_usage_daily` / `user_usage_totals` (tokens, cost, trips, itineraries per user); `/admin/usage` page gated by `ADMIN_EMAILS`
- [x] Upstash Ratelimit: 5 full generations, 20 single-day regenerations per user per UTC day (in-memory fallback)
- [x] `max_tokens` cap on every call; Sonnet 5.5 for full itineraries, Haiku 5.5 for single-day swaps (`ANTHROPIC_MODEL_FULL` / `ANTHROPIC_MODEL_DAY`)
- [x] Prompt order: static instructions, then the country catalog, both cached; log cache read/write tokens
- [x] Redis: country catalogs with sliding TTL; whole itineraries by hash of model + full prompt
- [x] Apply the migration to the shared DB; merge into `main` (fast-forward, Dec 16, 2026)
- [x] **(you)** Vercel env: removed `ANTHROPIC_MODEL`, `MODEL_INPUT_USD_PER_MTOK`, `MODEL_OUTPUT_USD_PER_MTOK`; added `ADMIN_EMAILS` (Dec 16, 2026)
- [ ] Check `/admin/usage` and one live Sonnet trip in production

Seed data (done alongside Phase 3; the planner needs enough places per city to fill a stay):
- [x] Second pass: 180 → 555 places, 75 new cities, stay data for each (on `main`, shared DB reseeded)
- [x] Third pass: every country at Italy's depth, ~88–93 places each (~900 total), 50 more cities, time zones and wizard cities; seed `bestSeason` now feeds scoring (commit 5b5edbc, on `main`; shared DB reseeded Dec 16, 2026)
- [x] `prisma/seed/lib/data.test.ts`: unique names, stay data per city, valid categories, coordinates near their city
- [ ] **(you)** Spot-check booking notes, links, Brazil event dates (Carnival 2027, Parintins); set `lastVerified`
- [ ] Re-run real-data route checks on the full data; known weak spots: Greece island zigzag (no ferry graph), day-trip towns occasionally winning a base
- [x] **(you)** Upstash for Redis via Vercel Marketplace (`via-redis`, iad1, free, eviction on; env vars carry a `VIA_REDIS_` prefix)
- [x] **(you)** Anthropic monthly spend limit $25, email alert at $10
- Skipped for now: Google Cloud and Mapbox budget alerts (under 5 users; nothing billable on Google yet). Phase 4's Places API daily quota cap is required before turning Places on

## Phase 3.5 — Profile and my trips

Branch `phase-3.5-profile-trips` (Dec 17, 2026). A profile page lists every trip a user has made, so plans are never lost when a tab closes. Trips data and access rules already exist; later phases add tabs here.

Now:
- [x] `/profile` with the user's Google name and photo, linked from the site header ("My trips")
- [x] Trips grouped as Upcoming, Past (end date passed) and Drafts (planned but never generated); drafts reopen in the wizard (`/plan?trip=<id>`)
- [x] Trip card: countries, dates, cities in order, a mini route map (plain SVG, no map tiles) and a link to open the trip
- [x] Only each trip's current itinerary on the profile; older versions are reachable from inside the trip (Versions picker, read-only view, "make this the current version")
- [x] Duplicate a trip: same countries, cities, flights and sliders, new start date, same length; opens as a draft in the wizard
- [x] Delete a trip with a confirm step (itineraries and days cascade)
- [x] Trips marked `completed` once the end date passes in the trip's own time zone (last day's zone, else the country's), checked when the profile loads; a generated trip is `planning`
- [x] Empty state: "No trips yet" with a Plan a trip button
- [x] Access: queries filter on `createdBy = user`; RLS policies on trips, itineraries and days already limit rows to members
- [ ] Try it on the Vercel preview, then merge

Later, as each phase adds data:
- [ ] Shared trips you were invited to, labeled with your role (Phase 5)
- [ ] Wish list tab (Phase 6)
- [ ] Public profile with published trips (Phase 8)
- [ ] Ratings on past trips, feeding learning from usage (Phase 9)
- [ ] Countries-visited globe and simple stats (trips taken, days traveled)

## Phase 4 — Live data (Vercel Cron + `packages/integrations`)

Scheduled jobs run on Vercel Cron (daily or weekly, which the Hobby plan allows). Move a job to
Upstash QStash only if it needs retries, fan-out per trip or runs longer than a function can.

Events
- [ ] **(you)** Ticketmaster Discovery API key
- [ ] Daily cron: events for live countries, next 6 months; dedupe on name + start date + city; Redis per country/month, 24 h
- [ ] Hand-seed recurring Italy festivals and sagre; match events to trip days by city + date overlap
- [ ] Remove the Eventbrite scraper plans (`scraper:run` placeholder)

Weather (Open-Meteo, credit line wherever shown)
- [ ] `weather_snapshots` table; historical averages at generation time
- [ ] Daily cron for trips starting within 14 days; forecasts cached in Redis for a few hours
- [ ] Swap rules: rain probability / heat vs each day's `setting` tags → suggestion (never automatic)

Opening hours (Google Places API, New)
- [ ] **(you)** Enable Places API (New), budget alert, daily quota cap
- [ ] Field mask: hours, special hours, business status only (check SKU tier first)
- [ ] Weekly refresh; recheck every place in a trip 7 days before start; flag closed-day and closure conflicts
- [ ] Check Google's caching terms for non-ID fields

## Phase 5 — Group features

- [ ] Invite by link; owner/editor/viewer enforced by RLS
- [ ] Per-person sliders; AI blends them and labels whose day is whose
- [ ] Thumbs up/down per activity; plan updates from votes
- [ ] Availability: friends mark dates; app suggests best window
- [ ] Per-person cost estimate; budget level the whole group can afford
- [ ] Live updates with Supabase Realtime; comments per day
- [ ] Weather swap approval UI; book-by reminders to the group
- [ ] Calendar export (.ics); share page preview image (Open Graph)

## Phase 6 — Wish lists

- [ ] `wishlist_items`; heart button on activity cards, community trips, quick plans
- [ ] Paste a TikTok/Instagram link to add a place (cheap model parses it)
- [ ] Private by default, shared per trip; group view merges lists with counts
- [ ] Generation ranks places on several friends' lists first (`packages/ml`)

## Phase 7 — Quick 1-day plans (beta, 5 US cities)

- [ ] NYC, Chicago, Miami, LA, San Diego with IANA zones and service areas; "Beta" label
- [ ] "Plan near me" button → location popup (never on page load), one-line reason, city picker fallback
- [ ] Round coordinates to ~1 km; store only city + zone
- [ ] Curated places per city with the same tags; Google Places nearby search to fill gaps (cached, logged)
- [ ] Inputs: time window, distance mode, group, sliders; live weather, open now, events today
- [ ] Mapbox Directions for walk/transit/drive times between stops (costs logged in `api_usage`); Mapbox Search Box for the city and place pickers
- [ ] Shareable like full trips

## Phase 8 — Community trips

- [ ] "Make public" (hide names; exact dates optional); browse by country, length, budget, tags
- [ ] Like, save (→ wish list), copy with own dates/group/sliders; group vote between trips
- [ ] Ranking: likes + copies weighted to recent activity; new-trip boost; report + hide until reviewed
- [ ] RLS: public trips readable by anyone, editable only by owner

## Phase 9 — Learning from usage (`packages/ml`)

- [ ] `interactions` table, index on `(target_type, target_id)`; log like, save, vote, copy, swap, kept, rating, view
- [ ] Bayesian-average popularity per experience and trip; blend with slider fit
- [ ] Keep slots for less-known places, more when the hidden-gems slider is high
- [ ] Embeddings in Supabase `pgvector`; per-user taste vectors; similar-place recommendations
- [ ] Weekly offline evaluation: recommended vs random places, liked/kept rate

## Phase 10 — Trip modes

The user picks a reason for the trip first; the globe lights up the best places for that reason on
their dates, and the itinerary follows that activity's rhythm. One engine runs every mode from a
config. Configs for all nine modes; two or three launch first (recommended: Relaxing, Cultural,
Photography, since they reuse existing data). Data groundwork lands at the start of Phase 3.

| Mode | Key questions | What changes | New data |
| --- | --- | --- | --- |
| Default | none | today's flow | none |
| Relaxing | pace, how many bases | low pace, 1–2 bases, few transfers, open afternoons | none |
| Cultural / new country | first visit? | etiquette, phrases, festivals on your dates, sights plus local spots | none |
| Romantic | occasion | dinner reservations, sunset spots, boutique stays | none |
| Photography | landscape/street/astro; drone | golden and blue hour, cloud cover, moon phase, crowd-free times, drone rules | sun/moon times (computed); drone rules per country |
| Skiing / snowboarding | skill, park or backcountry, gear, lift pass | early starts, rest days, après-ski, snowfall | resorts table |
| Mountaineering | experience, guided or not, altitude history | acclimatization and weather buffer days, huts, permits, guides | curated peaks, routes, huts, permits |
| Camping | car, backpacking or glamping | campsite each night, permit dates, gear list, fire rules | campgrounds table |
| Golf | handicap, rounds, walking or cart | tee times, book-ahead dates, green fees, non-golf time | courses table |

Mode config (Zod, in `packages/core`): `questions`, `slider_presets` (values and hidden sliders),
`destination_scoring` (season-aware globe ranking), `data_sources`, `generator_rules`, `day_shape`.

- [ ] Mode config type and registry in `packages/core`
- [ ] "What's this trip for?" step before the globe (Default keeps today's flow)
- [ ] Destination scoring per mode drives globe highlighting, season-aware
- [ ] A few mode questions; slider presets and hidden sliders per mode
- [ ] Generator (planner + prompt) reads each mode's rules and day shape
- [ ] Sun and moon times per day from coordinates and date (photography)
- [ ] Mountaineering safety: always recommend guides, clear "not a safety source" note, no route advice beyond curated data
- [ ] Log which modes get picked (feeds Phase 9)
- [ ] **(you)** Decide which two or three modes launch first
- Later: mixed-reason group trips and a romantic surprise mode (partner's view hides the plan); answers are already stored per user

## Later / not committed

Swap for similar nearby · rest days by pace · travel-day handling · packing list ·
local practical notes · crowd/safety notes · expense splitting · trip recap ·
Today view · offline PWA · "running late" reshuffle · iPhone app with share
sheet · PredictHQ · Supabase Pro at public launch · Open-Meteo paid plan once
the app earns money.
