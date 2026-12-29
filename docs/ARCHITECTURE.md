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

This section explains the actual scraping mechanism, since it is the part of
the system most likely to be unfamiliar. Both scraper variants work
identically at the Roblox-interaction level.

### 3.1 Step 1 — Obtain a session ID

The explore API refuses direct requests without a session. The scraper first
fetches the human-facing charts page:

```
https://www.roblox.com/charts/most-popular?age=all&country=all&device=all
```

and extracts a machine ID from the HTML `<head>` using a regular expression
(`backend/scripts/scraper.js:16`, explore-api fetch at line 40):

```javascript
const header = await res.text();
const sessID = header.match(/<head[^>]*data-machine-id="([^"]+)"/)?.[1];
```

If the page renders without that attribute, scraping fails ("No session ID
found") — this is the most fragile step in the pipeline, because it depends on
Roblox's HTML not changing.

### 3.2 Step 2 — Fetch each category's chart

With the session ID, the scraper calls the explore API once per category
(`backend/scripts/scraper.js:36-46`):

```
https://apis.roblox.com/explore-api/v1/get-sort-content?
    age=all & country=all & device=all &
    sessionid=<sessID> & sortID=<category>
```

The response is a JSON document whose `games` array is the chart. From a real
committed snapshot (`backend/data/top-trending/roblox-data-2026-12-13T18-09-40-272Z.json`):

```json
{
  "sortId": "top-trending",
  "sortDisplayName": "Top Trending",
  "games": [
    {
      "universeId": 383310974,
      "rootPlaceId": 920587237,
      "name": "[DAY 13 🎁] Adopt Me!",
      "playerCount": 621915,
      "totalUpVotes": 9711731,
      "totalDownVotes": 1519467,
      "isSponsored": false,
      "minimumAge": 0,
      "ageRecommendationDisplayName": "Maturity: Minimal",
      "contentMaturity": "minimal",
      "genreL1": "Roleplay & Avatar Sim"
    }
  ]
}
```

A few important properties of this data:

- **`universeId` is the stable identity** of a game. Names change; universe IDs don't. The dashboard links games by `universe_id` (`PRODUCT.md`).
- **`playerCount` is the live concurrent player count** at scrape time — the headline number Roblox's page hides.
- **`genreL1` is embedded in the chart response too**, but the pipeline also fetches a second, fresher genre source during enrichment (§3.4).
- **There is no rank field.** The order in the array is Roblox's ranking, but it isn't stored. The dashboard derives positions by sorting on `current_player_count` — this is disclosed in the UI (`frontend/lib/queries.ts:119-126`).

### 3.3 Step 3 — Persist

The two variants diverge here:

- **Node.js variant** writes `data/<category>/roblox-data-<timestamp>.json` via `fs.writeFileSync`, then the GitHub Actions workflow commits and pushes the files (`.github/workflows/scraper.yml:29-36`).
- **Edge Function variant** wraps each result as `{ category, scraped_at, data }` and inserts all categories in **one batch insert into `scrape_runs`** (`backend/supabase/functions/roblox-scraper/index.ts:100-112`), using the service-role key. Failures are per-category: one category's HTTP error doesn't abort the others.

**How `game_stats` gets populated**: this repository contains **no code that
writes to `game_stats`** — no checked-in script, edge function, or migration
inserts into it. The verified mechanisms are: raw responses land in
`scrape_runs` (edge function) and in `backend/data/` (Actions). The step that
transforms `scrape_runs` JSON into normalized `game_stats` rows exists on the
database/platform side, outside this repo. **[not in repo — see Open
Questions Q1]** The `game_stats` table and its public-read policy also predate
every checked-in migration, which corroborates that the ingestion pipeline was
built directly in the Supabase project.

### 3.4 Step 4 — Enrichment (genres + platform availability)

Chart rows carry only `genreL1`. The `roblox-enrichment` edge function
(`backend/supabase/functions/roblox-enrichment/index.ts`) adds a second layer
of per-game data, stored **once per universe** (a game property, not a
chart-category property):

1. **Diff**: call `get_unenriched_universes(50)` — a SECURITY DEFINER SQL
   function returning up to 50 universe IDs present in `game_stats` but
   missing from `game_enrichment` (migration `20261222000000`, lines 32-46).
2. **Genres**: batch-fetch `https://games.roblox.com/v1/games?universeIds=…`
   in batches of 50 with an `x-api-key` header (`ROBLOX_API_KEY` secret),
   extracting `genre_l1` and `genre_l2`.
3. **Platforms**: per universe, fetch
   `https://apis.roblox.com/cloud/v2/universes/<id>` and map
   `desktopEnabled` / `mobileEnabled` / `tabletEnabled` / `consoleEnabled`.
4. **Write**: upsert into `game_enrichment` with service-role credentials.

**Rate-limit and deadline guardrails** (all verified in the source):

| Guard | Value | Behavior on hit |
|---|---|---|
| Batch size | 50 universes | — |
| Inter-request delay | 750 ms | — |
| Overall deadline | 120 s | stops fetching, commits what it has, reports `deadline_hit: true` |
| Platform 429 (rate limit) | — | aborts remaining platform fetches, commits, reports `rate_limited: true` |
| Platform 404 | — | counts `platform_data_not_found`, writes null platform fields |
| Invalid universe IDs | BigInt-safe validation | rejected with a reason, reported — never silently dropped |

The scraper edge function triggers enrichment fire-and-forget after each
successful scrape (`roblox-scraper/index.ts:110-148`) — an enrichment failure
never fails the scrape, and the next scheduled run retries naturally. A
one-time CSV importer (`backend/scripts/importEnrichment.js`) back-filled
historical data, with `--dry-run` mode and the same ID-validation rules
(shared pure transforms in `backend/lib/enrichment-transforms.js`).

### 3.5 Cadence and shape of the archive

- Scrape pass: every 2 hours (GitHub Actions cron; PRODUCT.md confirms 2-hour cadence since 2026-12-13/14).
- Per pass: 4 categories × ~97–98 games each.
- Verified live (2026-12-21, `PRODUCT.md`): 21,751 rows in `game_stats`,
  56 snapshots per category, ~712 distinct games, 212 games in more than one
  category, 15 distinct `genre_l1` values, zero null player counts.
- **Snapshot timestamps are asynchronous across categories**: categories are
  scraped in sequence, so each category has its own latest timestamp. The
  dashboard never assumes all four share a timestamp — deltas compare each
  category against *its own* previous snapshot (`queries.ts` module
  doccomment, lines 24-29).

---

## 4. Database Schema

The Supabase project (`cknnqoeewcoukcbtscdt`) hosts three tables. Only
`game_enrichment` (and its helper function) has a checked-in migration — the
other two predate the repo. **[not in repo]**

### 4.1 `game_stats` — the historical archive (public read)

| Column | Type | Notes |
|---|---|---|
| `universe_id` | BIGINT | Roblox universe ID; part of PK |
| `chart_category` | TEXT | one of the four category keys; part of PK |
| `scraped_at` | TIMESTAMPTZ | observation time; part of PK |
| `game_name` | TEXT | display label (mutable; `universe_id` is the identity) |
| `current_player_count` | INTEGER | live concurrent players at scrape time |
| `total_upvotes` | INTEGER | cumulative votes at scrape time |
| `total_downvotes` | INTEGER | cumulative votes at scrape time |
| `content_maturity` | TEXT | nullable (`mild`, `minimal`, …) |
| `genre_l1` | TEXT | nullable in schema; no nulls observed live |

**Primary key**: `(universe_id, chart_category, scraped_at)` — one row per
game per category per scrape pass.

Consequences of this key design (verified against Postgres B-tree semantics):

- The PK index backs lookups by `universe_id` (leftmost column) — game-detail reads are efficient.
- It does **not** back filters on `chart_category` + time alone (leftmost-column rule). Windowed reads across all games page through results rather than relying on an index. Whether an out-of-band index on `(chart_category, scraped_at)` exists on the live database is unknown **[not in repo — Q2]**.
- The table is **append-only**: the key includes the timestamp, so history is never overwritten.
- **Duplicates are possible and real**: a game in multiple categories has one row per category; categories can also record identical counts at the same instant. Query code must dedupe deliberately (§7.3).

### 4.2 `scrape_runs` — raw scraper responses (private)

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `category` | TEXT | |
| `scraped_at` | TIMESTAMPTZ | |
| `data` | JSONB | the untouched explore-api response |

No checked-in migration; RLS is enabled with **no public policies** — verified
live that the publishable key gets 401/permission-denied (`PRODUCT.md`).
The dashboard never queries this table.

### 4.3 `game_enrichment` — per-universe enrichment (public read)

From migration `20261222000000_create_game_enrichment.sql` (verbatim):

```sql
create table public.game_enrichment (
  universe_id     bigint primary key,
  genre_l1        text,
  genre_l2        text,
  desktop_enabled boolean,
  mobile_enabled  boolean,
  tablet_enabled  boolean,
  console_enabled boolean,
  enriched_at     timestamptz not null default now()
);
```

- One row per universe (`universe_id` is the PK) — enrichment describes the game, not a chart appearance.
- All data columns are nullable: enrichment is **optional and may be partial**. Chart rows display even when enrichment is missing entirely.
- Naming asymmetry worth knowing: platform columns are `desktop_enabled`, `mobile_enabled`, `tablet_enabled`, but `console_enabled` — three without the `_enabled` suffix pattern and one with. (The edge function mirrors Roblox's camelCase: `desktopEnabled` → `desktop_enabled`.)
- The TypeScript type `GameEnrichment` (`frontend/lib/types.ts`) omits `enriched_at` because reads never need it.

**Helper function** (same migration):

```sql
create or replace function public.get_unenriched_universes(batch_size integer default 50)
returns table (uid bigint)
language sql security definer set search_path = '' stable
as $$ ... $$;
```

- Returns up to `batch_size` (clamped to [1, 200]) universe IDs in `game_stats` with no `game_enrichment` row.
- `SECURITY DEFINER` + `search_path = ''` so it safely reads both tables under its owner's rights.
- EXECUTE is revoked from `public, anon, authenticated` and granted to `service_role` only — done in *both* migrations because Supabase's default privileges re-grant to anon/authenticated on new functions (migration `20261222000001` exists purely to re-enforce this).

### 4.4 Table relationships

There are **no foreign keys** between the tables. `game_enrichment.universe_id`
logically references the set of universe IDs in `game_stats`, but the link is
conventional, maintained by the pipeline, and enforced only by the
`get_unenriched_universes` diff. Games can exist in `game_stats` briefly
before enrichment catches up (`enrichment_status: "pending"` in the UI).

---

## 5. Security Model

The dashboard is publicly readable, with a strict privilege wall:

| Table | anon (browser) | authenticated | service_role (edge functions) |
|---|---|---|---|
| `game_stats` | ✅ SELECT | ⚠️ policy exists for anon only **[exact policy not in repo]** | full |
| `game_enrichment` | ✅ SELECT (`"Public can read game enrichment"`, `TO anon`) | ❌ blocked (policy is `TO anon` only) | full |
| `scrape_runs` | ❌ no policy | ❌ no policy | full (writes raw responses) |
| `get_unenriched_universes()` | ❌ EXECUTE revoked | ❌ EXECUTE revoked | ✅ granted |

**Policy on `game_enrichment`** (verified, migration line 22-26):

```sql
create policy "Public can read game enrichment"
  on public.game_enrichment
  for select
  to anon
  using (true);
```

Note `to anon`: authenticated-role clients are *not* covered. Only `game_stats`'
policy (whose name is `"Public can read game stats"` per a live check recorded
in `PRODUCT.md`, but whose SQL is not in this repo) allows the read used by the dashboard.

### Credential discipline

- **Browser**: publishable key only, via two env vars —
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (`frontend/lib/supabase.ts:18-21`). These are safe to expose by design; RLS is the actual guard.
- **Edge functions**: service-role key and `ROBLOX_API_KEY` live only in
  Supabase secrets (`SUPABASE_SECRET_KEYS`, `ROBLOX_API_KEY`), read via
  `Deno.env.get`. Never in client code, never committed.
- **The enrichment edge function requires secret-key auth** (`auth: ["secret"]` in `withSupabase(...)`); the scraper function additionally accepts publishable. Neither writes anything the anon role could.
- `.env` files are gitignored (`.gitignore: /.env` and `/.env.*`).
- Writes to `game_stats`/`game_enrichment`/`scrape_runs` are impossible for
  the anon role: RLS grants no INSERT/UPDATE/DELETE, and the only writer paths
  hold the service key.

### Why this shape

The trust boundary is "the browser is hostile." Everything the browser can do
must be safe when done by any anonymous stranger: read-only SELECTs on exactly
two tables, no aggregation functions callable, no ingestion surface. The
pipeline is the trusted side and keeps its keys server-side. This is why new
database objects need explicit approval (AGENTS.md §4) — a careless
SECURITY DEFINER function or policy is the one way the wall gets a hole.

---

## 6. The Dashboard Frontend

### 6.1 Stack

Next.js 13 App Router (`frontend/app/`), React 18, TypeScript strict,
Tailwind CSS with a token-based theme, Recharts for all charts, `@supabase/supabase-js` for reads. Tests run on Vitest.

### 6.2 The Supabase client — lazy proxy

`frontend/lib/supabase.ts` creates the client lazily via a `Proxy`:

```typescript
let client: SupabaseClient | null = null;
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    if (client === null) {
      client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false } },
      );
    }
    return Reflect.get(client, prop, client);
  },
});
```

**Why**: CI runs `next build` with *no Supabase env vars at all* (prerendering
pages must not crash). A module-scope `createClient` would throw at import
time; the proxy defers creation until the first actual query. Any new data
module should import `supabase` from here — never create clients ad hoc.

### 6.3 Routes

| Route | Type | Reads | Purpose |
|---|---|---|---|
| `/` | client page | `getCategorySnapshot` ×4 | Overview: four category panels side by side; movers, entrants, exits per category |
| `/charts/[category]` | client page | `getCategorySnapshot` | One category's full table + history charts |
| `/genres` | client page | `getGenreTrend`, `getGenreConcentrationTrend` (via charts), `getGenreCombinationTrend`, `getGenreRankingComparison` | Genre research: trends, concentration (HHI), combinations, rankings |
| `/opportunities` | client page | `getGenreOpportunityMatrix` | Genre opportunity matrix (demand vs growth vs concentration scatter) |
| `/growth` | client page | `getGameGrowth` | Top growers/losers + matched-cohort genre growth |
| `/games/[universe_id]` | client page | `getGameHistory`, `getGenreAggregations`, `fetchGameEnrichmentById` | Game detail: full history timeline, genre landscape, enrichment |

All pages are client components (`"use client"`) that fetch in
`useEffect` with a `cancelled` guard, holding loading/error state inline —
there is **no data-fetching library** (no React Query/SWR), no shared
skeleton/error components, by design. The Overview page fetches each category
independently with `Promise.allSettled`-style per-category error handling: one
failing category degrades alone instead of blanking the page
(`frontend/app/page.tsx`).

### 6.4 History ranges

Every time-scoped view exposes the same five windows — including `/genres`
(despite a stale comment in `queries.ts:1058` mentioning a `GENRE_RANGES`
const that excludes `3h`; no such const exists — `GENRE_RANGES` is exported
from `GenreEndpointCharts.tsx:42` as an alias of `HISTORY_RANGES`).

Defined once in `frontend/lib/types.ts`:

```typescript
export const HISTORY_RANGES = [
  { key: "3h",  label: "3 hours", hours: 3   },
  { key: "1d",  label: "Daily",   hours: 24  },
  { key: "3d",  label: "3 days",  hours: 72  },
  { key: "1w",  label: "Weekly",  hours: 168 },
  { key: "1mo", label: "Monthly", hours: 720 },
] as const;
export const DEFAULT_HISTORY_RANGE = "1w";
```

`resolveHistoryRange(key)` (`queries.ts:278`) converts a key to
`{ fromUtc, toUtc }` ISO strings ending **now** (deliberately not
epoch-aligned, so the window always covers the freshest snapshots), falling
back to the default span for unknown keys. **Windowed query functions take
`fromUtc`/`toUtc` strings, not range keys** — the UI resolves the key first.

UI-wise there is no shared `RangeToggle` component; each page implements a
small inline radio group (`role="radiogroup"`, `aria-checked`, cycling
`tabIndex`), or `aria-pressed` buttons on the game-detail page.

### 6.5 Components (all 16, `frontend/components/`)

| Component | Used on | Role |
|---|---|---|
| `SiteHeader` | all | Nav + global game search (`searchGames`) + freshness indicator |
| `FreshnessIndicator` | header | Warns when a category's latest snapshot is > 5 h old (`STALE_THRESHOLD_MS`, `frontend/lib/format.ts:107`) |
| `CategoryPanel` | `/` | One category's ranked table with deltas |
| `MoversTable` | `/` | Biggest movers across categories |
| `DeltaBadge` | charts pages | Signed player-count delta chip |
| `ChartCategoryTick` | growth charts | Category-colored axis ticks |
| `GameEnrichmentSummary` | `/charts/[category]` | Genre/platform availability per game |
| `GameHistoryChart` | `/games/[id]` | Player-count timeline (deduped) |
| `GenreChart` | `/games/[id]` | Genre landscape bar chart |
| `GenreTrendChart` | `/charts/[category]` | Genre player totals over time |
| `GenreEndpointCharts` | `/genres` | Multi-line genre trend + full ranking table; owns `GENRE_RANGES` alias |
| `GenreInsights` | `/genres` | Combination trends + ranking comparison |
| `GenreConcentrationChart` | `/genres` | HHI concentration per genre over time |
| `GenreOpportunityMatrix` | `/opportunities` | Demand × growth × concentration scatter matrix |
| `GameGrowthChart` | `/growth` | Growers/losers bars |
| `GenreGrowthChart` | `/growth` | Genre vs market growth bars |

Chart tooltips are private functions inside their chart files
(`TrendTooltip`, `GenreBarTooltip`, `GameGrowthTooltip`, `ConcentrationTooltip`,
`OpportunityTooltip`) — deliberately not shared.

---

## 7. Query Layer Reference

All reads live in `frontend/lib/queries.ts` (20 exported functions). The
module doccomment states the governing rule:

> "Data access for the dashboard. PostgreSQL does filtering and aggregation;
> these helpers shape reads for the UI. Deltas are always computed against the
> latest snapshot *of the same category* strictly earlier than the current
> one — categories are never assumed to share timestamps."

### 7.1 The seven working principles

1. **PostgreSQL filters; TypeScript shapes.** Every query sends filters
   (`.eq`, `.gte`, `.lt`, `.ilike`, `.range`) so in-window rows are selected
   server-side. PostgREST cannot express `GROUP BY` from the client, so
   aggregation of filtered rows happens in TypeScript — acceptable at this
   archive's size (a full monthly window is ~30k rows) — or via `.rpc()` to a
   new DB function (requires explicit approval per AGENTS.md §4).
2. **Windows end at now.** `resolveHistoryRange` anchors the window's end at
   `Date.now()` so windows always include the freshest snapshots.
3. **Large windows are paginated.** Full-window reads loop with
   `.range(page*5000, …)` in 5000-row pages until short (`getGenreTrend`,
   `getGameGrowth`, etc.), because a monthly window exceeds PostgREST's
   max_rows.
4. **Categories are independent.** Category fetches use `Promise.allSettled`;
   one failing category never silences the rest. Deltas compare a category to
   *its own* previous snapshot.
5. **Multi-category membership is handled explicitly.** A game in several
   categories must not inflate totals ~4×; per-pass dedup and per-game
   first/last matching handle it.
6. **RLS boundaries are absolute.** Only `game_stats` and `game_enrichment`
   are touched; `scrape_runs` is never queried.
7. **Deltas use the same-category rule.** Movement is computed strictly
   within one category's snapshot sequence, never across categories.

### 7.2 Function inventory (with line numbers)

| Function | Lines | Signature / returns | Used by |
|---|---|---|---|
| `getLatestSnapshots` | 32 | `() → Promise<Record<category, {scraped_at, row_count}>>` — latest snapshot per category from a 1000-row newest-first scan | header freshness, opportunities, ranking comparison |
| `searchGames` | 60 | `(query, limit=8) → GameSearchResult[]` — `ilike` search across each category's latest snapshot only, ranked by `lib/game-search.ts` | `SiteHeader` search |
| `getSnapshotTimes` | 106 | `(category) → string[]` — distinct timestamps (newest first, limit 2000) | *no page/component callers currently; exported for tooling/tests* |
| `getCategorySnapshot` | 127 | `(category) → CategorySnapshot` — current + previous snapshot rows, movement, entrants, exits | `/`, `/charts/[category]` |
| `fetchGameEnrichmentById` | 220 | `(universeId) → GameEnrichment \| null` | `/games/[id]` |
| `fetchGameStatsPage` | 251 | `(universeId, fromUtc, toUtc, page, pageSize) → {data, error}` — paginated windowed rows for one game | *no page callers currently; supports future paginated game history* |
| `resolveHistoryRange` | 278 | `(key) → {fromUtc, toUtc}` — pure, synchronous | every range-toggled view |
| `getGenreOpportunityMatrix` | 338 | `(fromUtc, toUtc) → GenreOpportunityMatrix` — category-local snapshot pairs at window endpoints | `/opportunities` |
| `aggregateGenreOpportunityMatrix` | 361 | pure aggregator (rows → matrix) — separated for unit testing | tests, above |
| `getGenreAggregations` | 592 | `() → GenreStat[]` — latest snapshots deduped per universe, grouped by genre | `/games/[id]` |
| `getGameHistory` | 644 | `(universeId) → {rows, names}` — **all** rows for one game, every category, no window | `/games/[id]` |
| `dedupeHistoryRows` | 674 | pure — collapses only exact duplicates (same universe, instant, count) | `GameHistoryChart` |
| `getGenreTrend` | 698 | `(fromUtc, toUtc, pageSize=5000, category?) → GenreTrendPoint[]` | `/genres`, `/charts/[category]` |
| `getGenreConcentrationTrend` | 753 | `(fromUtc, toUtc, pageSize=5000) → GenreConcentrationPoint[]` (HHI) | `/genres` |
| `getGenreCombinationTrend` | 830 | `(fromUtc, toUtc, pageSize=5000) → combination points` | `/genres` (GenreInsights) |
| `getGenreRankingComparison` | 894 | `() → GenreRankingComparison \| null` | `/genres` (GenreInsights) |
| `getGenreStats` | 1018 | `(fromUtc, toUtc, limit=10) → top genres by total players` | *tests only currently* |
| `getHistoryRanges` | 1048 | `() → HISTORY_RANGES` | UI range pickers |
| `formatRangeLabel` | 1057 | `(key) → label` | UI |
| `getGameGrowth` | 1138 | `(fromUtc, toUtc, limit=20) → {growers, losers, market, byGenre}` | `/growth` |

### 7.3 The dedup rules (the subtlest part of the codebase)

`dedupeHistoryRows` (`queries.ts:674`) removes **only** rows sharing
universe_id, exact `scraped_at` instant, *and* identical
`current_player_count` (key: `` `${universe_id}\u0000${scraped_at}\u0000${current_player_count}` ``). Everything else is preserved:

- Rows at different timestamps within the same minute = distinct asynchronous observations (categories scrape in sequence) → kept.
- Same-instant rows with **conflicting** counts = contradictory evidence; dropping either would over/understate the series → both kept.

Growth (`getGameGrowth`) uses a different rule: when one game appears in
multiple categories at the same timestamp, the row with the **highest player
count wins** (category name breaks ties) — because counts repeat across
categories and the highest is the freshest scrape of that pass.

### 7.4 Example: adding a query function

The established shape (`frontend/lib/queries.ts`):

```typescript
export async function getGenreAverages(rangeKey: HistoryRangeKey): Promise<GenreAverage[]> {
  const { fromUtc, toUtc } = resolveHistoryRange(rangeKey);

  const { data, error } = await supabase
    .from('game_stats')
    .select('genre_l1, current_player_count')
    .gte('scraped_at', fromUtc)
    .lte('scraped_at', toUtc);

  if (error) throw new Error(`getGenreAverages failed: ${error.message}`);
  if (!data) return [];

  // PostgREST can't GROUP BY from the client: aggregate small windows in TS,
  // or use .rpc() to a new DB function (requires explicit approval).
  const groups = new Map<string, { total: number; count: number }>();
  for (const row of data) {
    const g = groups.get(row.genre_l1) ?? { total: 0, count: 0 };
    g.total += row.current_player_count;
    g.count += 1;
    groups.set(row.genre_l1, g);
  }
  return [...groups.entries()].map(([genre_l1, { total, count }]) => ({
    genre_l1, avg_player_count: total / count, sample_count: count,
  }));
}
```

---

## 8. Design System

All visual decisions flow from `frontend/lib/tokens.ts` ("Instrument Panel"):
a dark, low-glare research console. Near-black ground, lifted panels,
hairline rules, mono numerals, color reserved for meaning.

| Token | Value | Meaning |
|---|---|---|
| `ground` | `#0b0d0e` | page background |
| `paper` / `paperDeep` | `#121517` / `#181c1e` | panel surfaces |
| `ink` / `inkSoft` / `inkFaint` | `#e8e9e5` / `#a6aaa4` / `#878b84` | text steps |
| `rule` / `ruleStrong` | `#23282a` / `#33383b` | hairlines |
| `accent` / `accentDeep` | `#e3b25c` / `#c8933f` | instrument amber: focus, selection, links |
| `gain` / `loss` | `#4cc38a` / `#ef7a6d` | movement only — green *means* gained, red *means* lost (CVD-distinct pair) |
| `CATEGORY_HUES` | `#ff8d7d` trending · `#45c9a0` upcoming · `#6fa8ff` playing · `#d9a441` earning | category identity (plain `Record`; there is no `categoryHue()` function) |
| `GENRE_HUES` | 6 colors, e.g. `#338ced` blue, `#e76624` orange | genre series palette |

Genre → color assignment is **deterministic by identity, not rank**:
`genreColor(genre)` FNV-1a-hashes the genre name into the 6-slot palette, so
"Simulation" keeps its color across range switches and page loads even as its
rank changes. Typography: Archivo (sans, prose) + IBM Plex Mono (numerals,
timestamps, deltas — "the analytical voice"), loaded in
`frontend/app/layout.tsx`. The mono register is deliberately restricted to
data; prose stays sans.

---

## 9. Repository Layout

```
roblox-top-charts-data/
├── AGENTS.md                    # authoritative constraints (architecture, DB, security)
├── PRODUCT.md                   # product context, verified data facts, decisions
├── DASHBOARD_REDESIGN_CRITIQUE_AND_STRATEGY.md  # approved UI/UX specification
├── README.md
├── .github/workflows/ci.yml     # frontend + backend CI
├── docs/
│   ├── ARCHITECTURE.md          # ← this document
│   └── git-workflow.md          # branch/PR conventions
├── frontend/                    # the dashboard (Next.js)
│   ├── app/                     # routes (see §6.3)
│   ├── components/              # 16 components (see §6.5)
│   ├── lib/
│   │   ├── queries.ts           # all data access (20 exported functions)
│   │   ├── queries.test.ts      # + 9 more test files
│   │   ├── supabase.ts          # lazy publishable-key client
│   │   ├── types.ts             # CHART_CATEGORIES, HISTORY_RANGES, row types
│   │   ├── tokens.ts            # design tokens
│   │   ├── format.ts            # formatting + STALE_THRESHOLD_MS
│   │   └── game-search.ts       # search normalization + ranking
│   └── package.json             # next 13, react 18, recharts, vitest
└── backend/                     # the scraper (separate app in one repo)
    ├── scripts/
    │   ├── scraper.js           # Node scraper → JSON files (GitHub Actions)
    │   ├── importEnrichment.js  # one-time CSV → game_enrichment importer
    │   ├── json-to-csv.js       # data export utility
    │   └── getUIDgenres.js, getUIDplatforms.js, updateUID*.js, createUIDlist.js,
    │       checkUIDenrichment.js   # enrichment tooling
    ├── lib/enrichment-transforms.js  # pure ID-validation + merge logic (unit-tested)
    ├── data/                    # committed raw snapshots (first scraper runs)
    ├── supabase/
    │   ├── config.jsonc         # local Supabase config (project_id: scraperLogic)
    │   ├── migrations/          # game_enrichment + ACL hardening (2026-12-22)
    │   └── functions/
    │       ├── roblox-scraper/     # Deno edge function → scrape_runs
    │       └── roblox-enrichment/  # Deno edge function → game_enrichment
    └── .github/workflows/scraper.yml  # cron every 2h, commits JSON
```

---

## 10. Build, Test, and CI

### Frontend (`frontend/`)

```bash
npm install
npm run dev        # next dev
npm run build      # next build (runs with NO env vars in CI — lazy client makes this work)
npm run lint       # next lint
npm run test       # vitest run (10 test files; vitest.config.ts stubs env vars)
```

Required env (local `.env.local`, never committed): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

### Backend (`backend/`)

```bash
npm install
npm run lint          # eslint over lib/ test/ importEnrichment.js
npm run test          # node --test test/*.test.js
npm run test:dry-run  # enrichment import dry-run (needs env vars)
```

Scraper needs `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` (edge) or
`SUPABASE_SERVICE_ROLE_KEY` (importer), `ROBLOX_API_KEY`.

### CI (`.github/workflows/ci.yml`)

Two jobs, least-privilege (`contents: read`), concurrency-canceled per
branch: **Frontend** — Node 22, `npm ci`, verify `next --version`
(install-only foundation; lint/typecheck/test/build are planned additions per
the workflow comments). **Backend** — `npm ci`, `npm ls`, then Deno 2.9.10
with `deno cache --frozen-lockfile` against the scraper's `deno.lock`
(lockfile enforcement is the actual check).

Separately, `backend/.github/workflows/scraper.yml` is the production
scheduler: every 2 hours, run `scraper.js`, commit any new JSON in `data/`
with the `github-actions[bot]` identity.

---

## 11. Known Limitations & Architectural Findings

Findings from the architectural review, each verifiable in source:

**W1 — No index strategy is visible for the dominant query pattern.** Most
reads filter by `chart_category` + `scraped_at` over ranges. The only known
index (the PK) leads with `universe_id` and cannot serve those filters
(leftmost-column rule). Result: windowed queries degrade toward full scans as
the archive grows, mitigated today only by small absolute size (21.7k rows).
Mitigation in code: strict `.range()` pagination. Remedy candidate (needs
approval): index on `(chart_category, scraped_at)`.

**W2 — Client-side aggregation scales linearly with archive size.** The
monthly window already moves ~30k rows to the browser to group in TypeScript.
PostgREST can't GROUP BY; the escape hatches are a materialized view or an
`.rpc()` SQL function — both schema changes requiring approval.

**W3 — The scraping session-id extraction is fragile.** A regex against
Roblox's HTML `<head>` `data-machine-id` attribute. Any Roblox page-structure
change silently breaks ingestion at step one (the error path exists, but the
dependency is structural).

**W4 — Duplicate-observation semantics are subtle and scattered.** Same-pass
repeats across categories are handled by three different rules (history
dedup, growth max-wins, opportunity one-canonical-row-per-universe). Each is
correct locally and documented at its site, but there is no single spec of
"what counts as one observation."

**W5 — Asynchronous category snapshots are handled but not normalized.**
Categories record their own timestamps; views that look "aligned" (e.g.
opportunity matrix endpoints) select the latest snapshot *at or before* each
endpoint per category and disclose actual stamps in the UI. Correct, but it
means cross-category comparisons carry up to a few minutes' skew by design.

**W6 — `getSnapshotTimes` and `fetchGameStatsPage` are currently uncalled
exports** (tests only). They exist to support pagination/freshness work; dead
exports are a minor hygiene cost.

**W7 — Enrichment is eventually-consistent and may stay partial.** 404s on
platform lookups and rate limits mean `game_enrichment` rows with nulls, and
the 50-per-run batch means new games appear unenriched for a cycle or two.
The UI models this honestly (`EnrichmentStatus = available | pending |
unavailable`) — chart rows always render regardless.

**W8 — The scraper commits JSON to git forever.** `backend/data/` grows
without bound in the repo (though only 8 files per category from the earliest
runs are present now — the Edge Function variant writes to `scrape_runs`
instead, suggesting the Actions variant is legacy or archival).

**Strengths worth preserving**: the lazy Supabase client (build without
secrets); per-category failure isolation; dedup rationale documented inline at
each site; honest derived-position disclosure; enrichment as optional data
that never gates chart rows; and a security model where the browser genuinely
can do nothing but read two tables.

---

## 12. Open Questions & Unverified Areas

Things this document deliberately does **not** assert, because they cannot be
verified from the repository:

| # | Question | What we know |
|---|---|---|
| Q1 | What transforms `scrape_runs` JSON into `game_stats` rows? | No code in this repo writes `game_stats`. Either an external process/database-side job does it, or it happened historically. The table predates all checked-in migrations. |
| Q2 | What indexes exist on `game_stats` in the live database? | Only the PK is documented. An out-of-band `(chart_category, scraped_at)` index may exist (see W1). |
| Q3 | What schedules the `roblox-scraper` edge function? | GitHub Actions schedules `scraper.js` (the file writer). No cron config for the edge function is in the repo (`config.jsonc` has none; PRODUCT.md confirms both variants exist). Presumably a Supabase scheduled-function config outside the repo. |
| Q4 | Exact SQL and full policy list of `game_stats` RLS. | PRODUCT.md records a live check naming `"Public can read game stats"` (SELECT, anon) and notes nothing else existed as of 2026-12-21 — but the SQL itself is not checked in. |
| Q5 | Does `scripts/validate_palette.js` exist anywhere? | `tokens.ts:63` cites it for palette validation, but no such file is in this repo. |
| Q6 | Deployment target of the frontend (Vercel, etc.). | No deploy workflow or config in the repo; only CI. |

**Convention for future changes**: when one of these is resolved, update this
section and the relevant body section together — this file is the single
source of technical truth for the project.
