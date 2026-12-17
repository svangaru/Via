# Setup: local dev and production

Everything Via needs, from fresh accounts to a live Vercel deploy. Every value
here goes in your local `.env` and in Vercel → Project → Settings →
Environment Variables. [`.env.example`](../.env.example) lists them all.

## 1. Supabase (Postgres)

The app talks to Postgres through Prisma only. It does not use the Supabase JS
client, so you need just the two connection strings: no anon key, no service
role key, no project URL.

1. Create a project at [supabase.com](https://supabase.com) and save the
   **database password** you choose. If you lose it, reset it under
   Project Settings → Database.
2. Click **Connect** (top bar) → **ORMs** → **Prisma**. Copy:
   - `DATABASE_URL`: the **transaction pooler** string (port **6543**, ends in
     `?pgbouncer=true`). The app uses it at runtime.
   - `DIRECT_URL`: the **session pooler** string (port **5432**). Prisma uses it
     for migrations.
3. Replace `[YOUR-PASSWORD]` in both strings with your password. If the password
   contains `@ : / ? # %`, URL-encode it (or pick a password without them).
4. Create the tables and load the data:
   ```bash
   pnpm db:deploy   # apply every migration, partitions included
   pnpm db:seed     # countries, experiences, sample events
   ```
   Vercel never runs migrations. Run `pnpm db:deploy` yourself whenever you add one.

## 2. Google login (Supabase Auth)

Supabase Auth runs the Google sign-in; the app never sees Google's secret.

**Google Cloud** ([console.cloud.google.com](https://console.cloud.google.com)
→ pick or create a project → **APIs & Services → OAuth consent screen**, shown
as *Google Auth Platform* on newer accounts):

1. **Branding**: app name **Via**, your support email.
2. **Audience**: External. While the app is in *Testing*, add your Google account
   under test users (or publish the app).
3. **Clients → Create client → Web application**, name it `Via`:
   - Authorized JavaScript origins: `http://localhost:3000`,
     `https://<your-vercel-url>`, and any branch preview URL you want to sign
     in on (e.g. `https://<project>-git-<branch>-<vercel-team>.vercel.app`).
     Google allows no wildcards here, so other preview URLs use the fallback.
   - Authorized redirect URIs: Supabase's callback,
     `https://<project-ref>.supabase.co/auth/v1/callback` (copy it from step 4)
4. Copy the client ID and secret (Google shows the secret only once).

**Supabase**:

4. **Authentication → Sign In / Providers → Google**: turn it on, paste the
   client ID and secret, and copy the **Callback URL** shown there into the
   Google client (step 3).
5. **Authentication → URL Configuration**:
   - Site URL: `https://<your-vercel-url>`
   - Redirect URLs: `http://localhost:3000/**`, `https://<your-vercel-url>/**`,
     and `https://*-<vercel-team>.vercel.app/**` so preview deployments can sign in
6. Env vars, from **Connect → App Frameworks** (or Project Settings → API Keys):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the **publishable** key
     (`sb_publishable_…`). Never the `sb_secret_…` key.
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID` = the Google client ID from step 4 (public;
     no secret goes in the app).

Sign-in flow: `/auth/signin` shows Google's own button (Google Identity
Services). Google returns an ID token straight to the page, which hands it to
Supabase with `signInWithIdToken` (plus a nonce), so Google's consent screen
names your site instead of `<project-ref>.supabase.co`. If the button can't
load (no client ID, or an origin Google doesn't allow), the page falls back to
the redirect flow: Google → Supabase → `/auth/callback`, which sets the session
cookies. Either way a trigger on `auth.users` creates the matching row in
`users`.

## 3. Anthropic API key

[platform.claude.com](https://platform.claude.com) → **Settings → API Keys →
Create Key** (name it `via`). Copy it once into `ANTHROPIC_API_KEY`. Make sure
**Billing** has credits, or live generation fails and the app falls back to the
mock engine.

Full trips are written by `ANTHROPIC_MODEL_FULL` (default `claude-sonnet-5-5`)
from the route planner's plan; day redos use `ANTHROPIC_MODEL_DAY` (default
`claude-haiku-5-5`). The old `ANTHROPIC_MODEL` and `MODEL_*_USD_PER_MTOK` vars
are no longer read: costs come from the price table in
[`packages/integrations/src/pricing.ts`](../packages/integrations/src/pricing.ts) (update it if prices change).

## 4. Vercel

1. vercel.com → **Add New → Project** → import `svangaru/Via`. Set **Root
   Directory** to `apps/web` and keep the other defaults: Vercel installs the
   whole workspace from the repo root (`packages/db` runs `prisma generate` on
   install), then runs `next build` in `apps/web`.
2. Add the env vars from steps 1–3, ticking **Production** and **Preview** for
   each. Set `GENERATION_ENGINE=live` (or `mock` for zero API cost).
3. **Storage → Marketplace → Upstash for Redis** → connect it to the project.
   It injects `VIA_REDIS_KV_REST_API_URL` / `_TOKEN` (or unprefixed `KV_REST_API_*`), which
   [`packages/integrations/src/redis.ts`](../packages/integrations/src/redis.ts) reads, so you can leave the
   `UPSTASH_REDIS_REST_*` vars blank. Without Redis, rate limiting and caches
   fall back to per-instance memory.
4. Deploy, then add the deployed URL to Supabase's URL Configuration and the
   Google client's JavaScript origins (step 2).

To copy Vercel's env vars down for local use, run `vercel env pull .env.local`
at the repo root. Every script loads the root `.env.local` first, then `.env`.

## 5. Smoke test

- `/` loads; **Log in** → Google → lands on `/globe`.
- Pick a country → wizard → **Generate** → itinerary at `/trip/[id]`.
- Logged out, `/plan` and `/trip/[id]` redirect to sign-in.

## Optional cost guardrails

These have defaults, so you only set them to override: `GEN_DAILY_FULL_LIMIT` (10; people in `ADMIN_EMAILS` have no daily caps),
`GEN_DAILY_DAY_LIMIT` (20), `GEN_MAX_LIVE_DAYS` (21), `GEN_LIVE_MAX_TOKENS`
(16000), `GEN_LIVE_DAY_MAX_TOKENS` (2000). `/api/generate` has
`maxDuration = 300`s (Sonnet writing a two-week trip takes a couple of minutes;
Claude is abandoned at 240 s and the planner's itinerary is used instead).

## Usage audit

Every Claude call is a row in `api_usage` (tokens incl. cache, cost in
micro-dollars, latency, status); every generation request is a row in
`generation_logs` (full or day, what made it: claude / planner / cache / mock,
ok / fallback / rate_limited / error). The views `user_usage_daily` and
`user_usage_totals` add them up per user, with trips and itineraries created.
Set `ADMIN_EMAILS` and open `/admin/usage` to see them.
