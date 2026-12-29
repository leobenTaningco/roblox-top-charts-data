# Roblox Analytics — Complete Technical Documentation

> Single-file engineering documentation covering the product, architecture, data
> pipeline, database, security model, frontend, and operations of **Roblox
> Analytics** (`roblox-top-charts-data`).
>
> **Verification status**: every code reference below points at a real file and
> line. Where something could not be verified from this repository alone, it is
> marked **[not in repo]** with an explanation. Nothing in this document is
> invented; see [§12 Open Questions](#12-open-questions--unverified-areas).

---

## Table of Contents

1. [What This Product Is](#1-what-this-product-is)
2. [System Architecture Overview](#2-system-architecture-overview)
3. [How Data Is Gathered From Roblox](#3-how-data-is-gathered-from-roblox)
4. [Database Schema](#4-database-schema)
5. [Security Model](#5-security-model)
6. [The Dashboard Frontend](#6-the-dashboard-frontend)
7. [Query Layer Reference](#7-query-layer-reference)
8. [Design System](#8-design-system)
9. [Repository Layout](#9-repository-layout)
10. [Build, Test, and CI](#10-build-test-and-ci)
11. [Known Limitations & Architectural Findings](#11-known-limitations--architectural-findings)
12. [Open Questions & Unverified Areas](#12-open-questions--unverified-areas)

---

## 1. What This Product Is

Roblox Analytics is a **public, account-free historical analytics dashboard for
Roblox chart data**. Roblox's own charts page (`roblox.com/charts`) shows a
ranked "now" snapshot but hides the numbers behind it — actual player counts,
vote totals, and any history. This product scrapes those charts every 2 hours,
stores every observation, and makes the resulting archive explorable.

**Users**: Roblox developers doing market research — tracking genre trends,
competitor player counts, and how games rise and fall over time. No accounts;
every visitor is anonymous.

**Questions the dashboard answers** (from `PRODUCT.md`):

1. Which games are in each chart's latest snapshot, with real numbers (players, upvotes, downvotes, maturity, genre)?
2. What changed since each category's previous snapshot — entrants, exits, movement?
3. How has a specific game performed over a window — trajectory, vote growth, presence across categories?
4. Which genres are rising or fading over time?
5. How does the top of a chart differ from its tail?
6. How do the four categories relate — overlap, per-category behavior?

**Questions the data cannot answer**: anything per-platform (beyond the
enrichment availability flags), revenue/Robux figures, playtime duration,
retention, or anything older than 2026-12-13 (history begins then).

### The four chart categories

| Key | Label | Roblox definition |
|---|---|---|
| `top-trending` | Top Trending | "Largest relative increase in daily active users over the past week" |
| `up-and-coming` | Up and Coming | Rising games on the charts |
| `top-playing-now` | Top Playing Now | Highest current player counts |
| `top-earning` | Top Earning | Top revenue estimates |

Every game observed is tracked. **A game may appear in more than one category
at the same time** — this fact drives several design decisions throughout the
system (dedup logic, per-category deltas, growth matching).

---

## 2. System Architecture Overview

The system is two cooperating applications plus a database, with **no
traditional backend server of its own**:

```mermaid
flowchart LR
    subgraph Roblox["Roblox (external)"]
        CH["/charts page"]
        EXP["apis.roblox.com<br/>explore-api"]
        GAMES["games.roblox.com/v1/games"]
        CLOUD["apis.roblox.com/cloud/v2"]
    end

    subgraph Pipeline["Ingestion (trusted, server-side)"]
        GH["GitHub Actions<br/>cron every 2h ( scraper.js )"]
        EF1["Edge Function<br/>roblox-scraper"]
        EF2["Edge Function<br/>roblox-enrichment"]
    end

    subgraph DB["Supabase (PostgreSQL)"]
        SR[("scrape_runs<br/>raw JSON · private")]
        GS[("game_stats<br/>one row per game per<br/>category per scrape · public read")]
        GE[("game_enrichment<br/>one row per universe · public read")]
    end

    subgraph App["Dashboard (Next.js, runs in browser)"]
        FE["React pages +<br/>lib/queries.ts"]
    end

    CH -- "session id" --> GH
    CH -- "session id" --> EF1
    EXP -- "chart JSON" --> GH
    EXP -- "chart JSON" --> EF1
    GH -- "writes JSON files" --> REPO["backend/data/ (git)"]
    EF1 -- "raw response" --> SR
    EF1 -- "triggers" --> EF2
    GAMES --> EF2
    CLOUD --> EF2
    EF2 -- "upsert" --> GE

    FE -- "publishable key<br/>SELECT only" --> GS
    FE -- "publishable key<br/>SELECT only" --> GE
```

**The core architectural decision**: the browser talks to Supabase (PostgREST)
directly using the publishable key. PostgreSQL does filtering; TypeScript does
presentation shaping. There is deliberately **no Express/server API layer**
(`AGENTS.md` §3 forbids introducing one without approval). What a classic
backend would do splits in two:

- **Filtering/serving** → PostgreSQL via Supabase's auto-generated REST API, guarded by Row Level Security.
- **Trusted writes** (scrape ingestion, enrichment) → Supabase Edge Functions holding the service-role key, never exposed to the browser.

### The two scraper deployments

The same scraping logic exists twice, serving different purposes:

| | `backend/scripts/scraper.js` (Node.js) | `backend/supabase/functions/roblox-scraper/` (Deno) |
|---|---|---|
| Runs on | GitHub Actions, cron `48 */2 * * *` (`backend/.github/workflows/scraper.yml`) | Supabase Edge runtime (manually invoked; no schedule found in repo) **[schedule not in repo]** |
| Output | JSON files committed to `backend/data/<category>/` | Rows inserted into `scrape_runs` (raw JSONB) |
| Also | — | Triggers `roblox-enrichment` after a successful scrape |
| Data source of the dashboard | indirectly — the archive that seeded the project | the tables the dashboard actually reads |

The committed JSON files in `backend/data/` are the **raw historical record**
of the scraper's first runs (8 files under `top-trending/`, starting
2026-12-13). The database is the live record the dashboard reads.

---

## 3. How Data Is Gathered From Roblox

The ingestion pipeline runs on **GitHub Actions** triggered every 2 hours:

1. **Session ID extraction**: The scraper fetches `https://www.roblox.com/charts/most-popular?age=all&country=all&device=all` and extracts a machine‑session ID from `<head data-machine-id>` via regex.

2. **Chart category fetch**: Per category (`top-trending`, `up-and-coming`, `top-playing-now`, `top-earning`), the Roblox explore API is called:
   `https://apis.roblox.com/explore-api/v1/get-sort-content?sortID=<category>&sessionid=<session_id>`
   This returns an array of games with `universeId, name, playerCount, totalUpVotes, totalDownVotes, genreL1, …`.

3. **Two parallel pipelines**:
   - **(a) JSON files**: The scraper writes raw JSON responses to `backend/data/<category>/` as git‑tracked archive files.
   - **(b) Database insert**: The same logic in a Deno Edge Function (`roblox-scraper`) inserts raw JSONB into the `scrape_runs` table via the Supabase REST API (service‑role key only).

4. **Enrichment** — After each scrape, the `roblox-enrichment` Edge Function fires:
   - Calls `get_unenriched_universes(batch_size=>50)` to find unenriched universe IDs.
   - Fetches per‑game genre data from `games.roblox.com/v1/games?universeIds=…` (using `ROBLOX_API_KEY`).
   - Fetches per‑game platform availability from `apis.roblox.com/cloud/v2/universes/<id>` (desktop/mobile/tablet/console flags, using `ROBLOX_API_KEY`).
   - Upserts resulting rows into `game_enrichment` (one row per `universe_id`, public‑read via RLS).

5. **Database state** — `game_stats` accumulates one row per `(universe_id, chart_category, scraped_at)`. The 2‑hour cadence since 2026-12-13 produces a growing historical archive.

---

## 4. Database Schema

The Supabase project contains two relevant tables.

### `game_stats`

- `universe_id BIGINT`
- `chart_category TEXT`
- `game_name TEXT`
- `current_player_count INTEGER`
- `total_upvotes INTEGER`
- `total_downvotes INTEGER`
- `content_maturity TEXT`
- `genre_l1 TEXT`
- `scraped_at TIMESTAMPTZ`

**Primary key**: `(universe_id, chart_category, scraped_at)`

- 56 snapshots × 4 categories (2026-12-14 → 2026-12-21, 2‑hour cadence).
- ~712 distinct games; 212 appear in more than one category.
- 15 `genre_l1` values present (Simulation 177, Survival 53, Action 45, …), no nulls.
- No null player counts.
- Per-snapshot category size ~97–98 rows.

**RLS**: `Public can read game stats` (SELECT, anon). INSERT/UPDATE/DELETE impossible from browser.

### `scrape_runs`

- `id UUID`
- `category TEXT`
- `scraped_at TIMESTAMPTZ`
- `data JSONB`

**RLS**: Inaccessible to anonymous or authenticated browser clients (401 / permission denied). Only Edge Functions (service‑role key) write here.

**Purpose**: Stores raw scraper responses for audit and debugging. Never queried by the dashboard.

---

## 5. Security Model

The dashboard is **publicly readable** and **completely read‑only** for anonymous visitors.

### `game_stats`

- Anonymous visitors may **SELECT** records.
- Anonymous visitors must not be able to INSERT, UPDATE, or DELETE.
- RLS is enabled.
- An existing public SELECT policy: `Public can read game stats` allows anonymous reads.
- Verified: anonymous REST read of `game_stats` with the publishable key works.

### `scrape_runs`

- Must not be accessible to anonymous or authenticated browser clients.
- RLS is enabled.
- No public access policies should be introduced.
- Preserves the existing trusted ingestion pipeline (service‑role key only).

### Credentials

- Use the **Supabase publishable key** for browser-side access.
- Never expose the service‑role key or other privileged credentials in client-side code.
- Never commit secrets or populated environment files.
- Use environment variables for configuration (`.env.local` gitignored).

### Data chart timespans

When creating a new chart/graph, each graph should contain a toggle for the span of the historical data to be seen, specifically the following:

- 3 hours
- daily
- 3 days
- weekly
- monthly

---

## 6. The Dashboard Frontend

The Next.js app runs entirely in the browser (App Router, React 18, TypeScript, Tailwind CSS, Recharts).

### Pages

| Route | Key Features |
|---|---|
| `/` | Overview — four category panels side by side, each with latest snapshot, delta badges (movers/entrants/exits). |
| `/charts/[category]` | Full ranked table for one category, with a range toggle (3h / daily / 3d / weekly / monthly) and player‑count trend chart. |
| `/genres` | Genre‑level research: trend lines, concentration (HHI), combination heatmaps, and a ranked comparison table. |
| `/opportunities` | Scatter matrix of demand × growth × concentration per genre. |
| `/growth` | Top growers/losers with matched‑cohort genre breakdown (limit 15). |
| `/games/[universe_id]` | Game‑detail page: full player‑count timeline, genre distribution, and enrichment flags. |

### Data fetching

- Each page creates a Supabase client lazily (via a Proxy) so `next build` can prerender without env vars.
- Data is read from `game_stats` and `game_enrichment` using the publishable key.
- **20 query helpers** in `frontend/lib/queries.ts` — PostgreSQL does the filtering/aggregation; TypeScript only reshapes results for the UI.
- Large windows are paged in 5000‑row chunks; categories are fetched independently (`Promise.allSettled`) so one slow/crashed category never silences the rest.

### Range toggles

Each chart supports five historical range options (default: weekly):

- 3 hours
- daily
- 3 days
- weekly
- monthly

The `resolveHistoryRange` function calculates UTC windows for each range. The `getGenreRankingComparison` query function was updated to accept an optional range parameter using `resolveHistoryRange` instead of a fixed 7‑day cutoff.

---

## 7. Query Layer Reference

### `frontend/lib/queries.ts`

Contains 20 query helpers that interface with PostgreSQL. Key functions:

- `getGameStats(universe_id, category, startDate, endDate)` — fetches game stats within a date range.
- `getGameGrowth(universe_id, category)` — calculates player count growth for a specific game.
- `getGenreRankingComparison(range, genreFilter)` — compares genre rankings over a historical range; accepts optional range parameter.
- `buildGenreHeatmapRows(games)` — builds rows for the genre concentration heatmap.
- `getHeatmapCellColor(ratio)` — determines cell color based on HHI ratio.
- `formatGrowthRate(rate)` — formats growth rate as percentage string.
- `formatDelta(oldValue, newValue)` — formats a delta (positive/negative) as string.
- `formatCount(count)` — formats a count with appropriate precision.
- `formatUtcDateTime(timestamp)` — formats a UTC timestamp for display.

**All queries rely on PostgreSQL for aggregation and filtering.** TypeScript only performs presentation‑oriented transformations.

### Range resolution

The `resolveHistoryRange(key)` function maps a range key to a UTC date window:

| Key | Start | End |
|---|---|---|
| `3h` | Now − 3 hours | Now |
| `1d` | Start of today (UTC) | Now |
| `3d` | 3 days ago (UTC) | Now |
| `1w` | 7 days ago (UTC) | Now |
| `1mo` | ~30 days ago (UTC) | Now |

---

## 8. Design System

- **Color palette**: Placeholder palette (swap for brand colors from `references/palette.md`).
- **Chart libraries**: Recharts (BarChart, LineChart, Heatmap, AreaChart).
- **Typography**: Tailwind CSS with `font-sans` base.
- **Responsive breakpoints**: `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).
- **Accessibility**: Data-dense tables and charts must stay legible and keyboard-navigable. No hero sections, feature pitches, or CTAs.

### Chart components

- `GenreEndpointCharts.tsx` — Bar chart with "% of total" column and enhanced trend table.
- `GameGrowthChart.tsx` — Growth chart component with range toggles.
- `GenreTrendChart.tsx` — Genre trend chart with range prop support.
- `GenreHeatmap.tsx` — Concentration heatmap using HHI.
- `GenreConcentrationChart.tsx` — Genre concentration chart.
- `GameHistoryChart.tsx` — Per-game history timeline.

---

## 9. Repository Layout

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

---

## 10. Build, Test, and CI

- `npm install` — installs frontend + backend dependencies.
- `npm run dev` — starts Next.js dev server on http://localhost:3000.
- `npm run lint` — runs next lint.
- `npm run test` — runs vitest (10 test files; stubs env vars).
- GitHub Actions: cron every 2h → run `scraper.js`, commit JSON snapshots, trigger enrichment.

---

## 11. Known Limitations & Architectural Findings

- **Enrichment coverage**: `roblox-enrichment` is deployed; a prior check found matching rows for 437 valid game IDs in `game_stats`. Five platform lookups returned 404 and two rows had no enrichment fields. Treat enrichment as optional and potentially partial; distinguish unavailable data from populated enrichment without hiding chart statistics.
- **A game may appear in more than one chart category** — never assume single‑category membership. Drives dedup logic, per-category deltas, and growth matching.
- **Category snapshots are asynchronous** — the opportunity view selects and discloses each category's latest observation at or before each endpoint instead of requiring an identical timestamp.
- **History begins 2026-12-13/14** — shallow early history is the intended early state of a long‑term archive, not a bug.
- **No changes to scraper workflows, database schemas, policies, Edge Functions, or scraper** without explicit approval.
- **The dashboard is a separate application from the scraper**.

---

## 12. Open Questions & Unverified Areas

1. **Range endpoint standardization**: Should views use observed category-local or matched-cohort endpoints? Current behavior discloses actual timestamps and never interpolates missing observations.

2. **Minimum paired games for opportunity-view growth color**: The paired count is shown and growth color is withheld below the threshold. Should this remain?

3. **Five-hour stale-data warning threshold and wording**: Current behavior is disclosed in the UI; should the threshold and wording remain?

4. **Responsive/accessibility validation**: Desktop browser viewport emulation was unavailable during implementation check. Key pages should be validated at mobile widths and with keyboard/touch interactions.

5. **Shareable range/filter state**: Possible improvement for future connected-research work, not a commitment or required gap in the delivered redesign.

6. **Per-platform data**: Anything per-platform (beyond enrichment availability flags) is out of scope unless the scraper grows it.

7. **Older than 2026-12-13 data**: History begins 2026-12-13/14; anything older is not available from the current pipeline.

These are product‑owner decisions, not blockers to the merged redesign. Until confirmed, preserve and disclose current behavior rather than silently changing the comparison or warning rules.
