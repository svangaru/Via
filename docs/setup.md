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

## 2. Google OAuth

[console.cloud.google.com](https://console.cloud.google.com) → pick or create a
project → **APIs & Services → OAuth consent screen** (shown as *Google Auth
Platform* on newer accounts).

1. **Branding**: app name **Via**, your support email.
2. **Audience**: External. While the app is in *Testing*, add your Google account
   under test users (or publish the app).
3. **Clients → Create client → Web application**, name it `Via`:
   - Authorized JavaScript origins: `http://localhost:3000` and
     `https://<your-vercel-url>`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google`
     and `https://<your-vercel-url>/api/auth/callback/google`
4. Copy the client ID and secret right away (Google shows the secret only once)
   into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

You only know the Vercel URL after the first deploy (step 5). Come back then
and add it here.

## 3. Anthropic API key

[platform.claude.com](https://platform.claude.com) → **Settings → API Keys →
Create Key** (name it `via`). Copy it once into `ANTHROPIC_API_KEY`. Make sure
**Billing** has credits, or live generation fails and the app falls back to the
mock engine.

`ANTHROPIC_MODEL` defaults to `claude-haiku-5-5`. For better itineraries use
`claude-sonnet-5-5`, and update `MODEL_INPUT_USD_PER_MTOK` /
`MODEL_OUTPUT_USD_PER_MTOK` so the logged cost estimates stay right.

## 4. NextAuth

- `NEXTAUTH_SECRET`: generate one with `openssl rand -base64 32`.
- `NEXTAUTH_URL`: `http://localhost:3000` locally; your Vercel URL in production.

## 5. Vercel

1. vercel.com → **Add New → Project** → import `svangaru/Via`. Set **Root
   Directory** to `apps/web` and keep the other defaults: Vercel installs the
   whole workspace from the repo root (`packages/db` runs `prisma generate` on
   install), then runs `next build` in `apps/web`.
2. Add the env vars from steps 1–4. Set `GENERATION_ENGINE=live` (or `mock` for
   zero API cost).
3. **Storage → Marketplace → Upstash for Redis** → connect it to the project.
   It injects `KV_REST_API_URL` / `KV_REST_API_TOKEN`, which
   [`packages/integrations/src/redis.ts`](../packages/integrations/src/redis.ts) reads, so you can leave the
   `UPSTASH_REDIS_REST_*` vars blank. Without Redis, rate limiting and caches
   fall back to per-instance memory.
4. Deploy, then set `NEXTAUTH_URL` to the deployed URL, add that URL to the
   Google client (step 2), and redeploy.

To copy Vercel's env vars down for local use, run `vercel env pull .env.local`
at the repo root. Every script loads the root `.env.local` first, then `.env`.

## 6. Smoke test

- `/` loads; **Log in** → Google → lands on `/globe`.
- Pick a country → wizard → **Generate** → itinerary at `/trip/[id]`.
- Logged out, `/plan` and `/trip/[id]` redirect to sign-in.

## Optional cost guardrails

These have defaults, so you only set them to override: `GEN_DAILY_FULL_LIMIT` (10),
`GEN_DAILY_DAY_LIMIT` (40), `GEN_MAX_LIVE_DAYS` (21), `GEN_LIVE_MAX_TOKENS`
(8000), `GEN_LIVE_DAY_MAX_TOKENS` (1500). `/api/generate` has
`maxDuration = 60`s.
