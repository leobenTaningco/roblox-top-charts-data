# Roblox Analytics

A public-facing historical analytics dashboard for Roblox chart data. No account required; every visitor is anonymous.

## How the Site Works

The dashboard reads from a PostgreSQL database (Supabase) that is populated by a trusted, server-side ingestion pipeline. The browser communicates with Supabase directly using a publishable key — there is no separate Express backend or intermediary API.

### Data flow from Roblox to dashboard

1. **Scrape** — Every 2 hours, a GitHub Actions workflow triggers a Node.js scraper (`backend/scripts/scraper.js`). It:
   - Fetches `https://www.roblox.com/charts/most-popular?age=all&country=all&device=all` to extract a machine‑session ID from the page's `<head data-machine-id>` attribute.
   - Calls the Roblox explore API per chart category (`top-trending`, `up-and-coming`, `top-playing-now`, `top-earning`) to get the current ranked list of games with player counts, vote totals, and embedded `genreL1`.
   - Persists the raw responses in two ways:
     - JSON snapshot files committed to `backend/data/<category>/` (historical archive, git‑tracked).
     - One‑batch row inserts into the `scrape_runs` table (raw JSONB, anon‑blocked).

2. **Enrich** — After each successful scrape, a Supabase Edge Function (`roblox-enrichment`) fires off and:
   - Diffs `game_stats` against `game_enrichment` via the `get_unenriched_universes(batch_size=>50)` SQL function.
   - Fetches per‑game genre data from `games.roblox.com/v1/games?universeIds=…` (using `ROBLOX_API_KEY`).
   - Fetches per‑game platform availability from `apis.roblox.com/cloud/v2/universes/<id>` (desktop/mobile/tablet/console flags, using `ROBLOX_API_KEY`).
   - Upserts the resulting rows into `game_enrichment` (one row per `universe_id`, public‑read, anon‑only).

3. **Dashboard** — The Next.js app (`frontend/app/`) runs entirely in the browser. On every page load it:
   - Creates a Supabase client lazily (via a `Proxy`) so `next build` can prerender without env vars.
   - Reads from `game_stats` and `game_enrichment` using the publishable key; Row Level Security (RLS) guarantees that only SELECT is allowed for anonymous visitors.
   - Fetches data through 20 query helpers in `frontend/lib/queries.ts` — PostgreSQL does the filtering/aggregation; TypeScript only reshapes results for the UI.
   - Pages through large windows in 5000‑row chunks; categories are fetched independently (`Promise.allSettled`) so one slow/crashed category never silences the rest.

### What the dashboard shows

| Route | Purpose |
|---|---|
| `/` | Overview — four category panels side by side, each with latest snapshot, delta badges (movers/entrants/exits). |
| `/charts/[category]` | Full ranked table for one category, with a range toggle (3h / daily / 3d / weekly / monthly) and player‑count trend chart. |
| `/genres` | Genre‑level research: trend lines, concentration (HHI), combination heatmaps, and a ranked comparison table. |
| `/opportunities` | Scatter matrix of demand × growth × concentration per genre. |
| `/growth` | Top growers/losers with matched‑cohort genre breakdown (limit 15). |
| `/games/[universe_id]` | Game‑detail page: full player‑count timeline, genre distribution, and enrichment flags (desktop/mobile/tablet/console). |

### How to run locally

```bash
# 1. Install dependencies (frontend + backend)
npm install   # from repo root

# 2. Create a local .env.local (never committed)
#    NEXT_PUBLIC_SUPABASE_URL=http://localhost
#    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=test_key

# 3. Start the dev server
npm run dev   # next dev on http://localhost:3000

# 4. Run checks
npm run lint      # next lint
npm run test      # vitest run (10 test files; stubs env vars)
```

### Security model

- **Anonymous reads only**: `game_stats` and `game_enrichment` have public SELECT policies; INSERT/UPDATE/DELETE are impossible from the browser.
- **scrape_runs is private**: no RLS policies for anon/authenticated; only Edge Functions (service‑role key) write there.
- **No secrets in client code**: the publishable key is safe because RLS is the actual guard; the service‑role key lives only inside Edge Functions.
- **`.env` and `.env.*` are gitignored**.

### Repository layout

```
README.md                # ← this file
AGENTS.md               # authoritative constraints (DB, security, no‑Express)
PRODUCT.md              # product purpose, live‑verified DB facts
DASHBOARD_REDESIGN_CRITIQUE_AND_STRATEGY.md  # approved UI/UX spec

frontend/               # Next.js dashboard (App Router, React 18, TS, Tailwind, Recharts)
backend/                # scraper (Node.js GitHub Actions + Deno Edge Functions)
  scripts/              # scraper.js → JSON files; importEnrichment.js CSV importer
  supabase/             # Edge Functions + migrations (game_enrichment + ACL hardening)
  data/                 # committed raw snapshots (first scraper runs)
  .github/workflows/    # cron every 2h → run scraper.js, commit JSON

docs/ARCHITECTURE.md    # full technical documentation (single file, all layers)
docs/git-workflow.md    # branch/PR conventions
```

## How Roblox Data Is Gathered (behind the scenes)

- **Session ID**: The explore API needs a session cookie. The scraper extracts it from Roblox's public charts page HTML via regex `data-machine-id`.
- **Chart fetch**: `https://apis.roblox.com/explore-api/v1/get-sort-content?...sessionid=…&sortID=<category>` → returns an array of games with `universeId, name, playerCount, totalUpVotes, totalDownVotes, genreL1, …`.
- **Two parallel pipelines**: (a) the Actions scraper writes JSON files to git; (b) the same logic in a Deno Edge Function inserts raw JSONB into `scrape_runs` and triggers enrichment.
- **Enrichment**: per‑game genre (`genre_l1/genre_l2`) and platform flags (`desktop_enabled/mobile_enabled/tablet_enabled/console_enabled`) from two additional Roblox APIs, batched at 50‑item intervals with 750 ms delays and a 120 s overall deadline.
- **Database**: `game_stats` holds one row per game per category per scrape (composite PK `(universe_id, chart_category, scraped_at)`). `game_enrichment` holds one row per universe (PK `universe_id`). Both are public‑read via RLS; `scrape_runs` is anon‑blocked.

> **Data is sourced directly from Roblox — no third‑party aggregation, no cached back‑fill beyond what the 2‑hour scraper produces.** The dashboard is a read‑only window into that archive.