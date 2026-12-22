# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js, React, TypeScript, Tailwind CSS, Supabase (PostgreSQL queried via Supabase JS from the browser). Documented in AGENTS.md. No separate backend.

## Users

Roblox developers doing market research: tracking genre trends, competitor player counts, and how games rise and fall over time. The dashboard is public and browsed anonymously — no accounts.

## Product Purpose

A historical analytics dashboard for Roblox chart data. Roblox's own charts page shows a ranked "now" snapshot with none of the numbers behind it. This product makes visible what it hides: player counts, the upvote/downvote totals backing trending status, historical player counts over time, and genres. Success means a developer can answer "how is this game actually performing over time?" with real data.

## Positioning

The long-term statistical archive of the Roblox charts. Neighboring products (Roblox's charts page, top-games lists) show only current rank and title. This is the only product tracking per-game player counts, vote totals, maturity, and genres across four chart categories on a 2-hour cadence — and the only one keeping that history.

## Operating Context

Data is produced by the existing scraper (`scraperLogic/`, separate from this app): GitHub Actions run every 2 hours since 2026-12-13; a Supabase Edge Function variant writes raw responses into `scrape_runs`. Chart categories: top-trending, up-and-coming, top-playing-now, top-earning. The dashboard reads from Supabase directly with the publishable key.

### Confirmed product decisions (user answers, 2026-12-21)

- **First-screen jobs:** scan the four chart categories with current rankings and numbers visible immediately, **and** see what changed since the last scrape (movers, gainers, drop-offs). Both were chosen together — the first screen serves both.
- **Time handling:** selectable range on data views (e.g. 24h / 7d / 30d / all), **7-day default**. The full archive is 7 days old today, so "all" and "7d" coincide now; ranges grow into the archive.
- **Feel:** overwhelming clutter and marketing gloss both ruled out. Density is welcome, but scannable; no hero sections, feature pitches, or CTAs. It is research tooling.
- **Data scope:** The existing `game_enrichment` table holds optional genre and platform details keyed by `universe_id`. It currently has no rows; chart entries remain visible and mark enrichment as pending or unavailable.

### Verified Supabase infrastructure (connection tested 2026-12-21)

Project `cknnqoeewcoukcbtscdt` (https://cknnqoeewcoukcbtscdt.supabase.co). The dashboard connects browser-side via Supabase JS with the publishable key — no separate backend. Verified live:

- `game_stats` (21,751 rows, RLS on): 56 snapshots × 4 categories, 2026-12-14 14:21 UTC → 2026-12-21 12:00 UTC, 2-hour cadence. ~712 distinct games; 212 appear in more than one category. 15 genre_l1 values present (Simulation 177, Survival 53, Action 45, …), no nulls. Per-snapshot category size ~97–98 rows. No null player counts.
- `scrape_runs` (228 rows, RLS on): confirmed inaccessible to the anonymous key (401 / permission denied) — stays private, never queried by the dashboard.
- RLS policies: exactly one — `Public can read game stats` (SELECT, anon) on `game_stats`. Nothing to add or change.
- Anonymous REST read of `game_stats` with the publishable key verified working.
- Publishable key available for the app's env config; never the service-role key.

## Capabilities and Constraints

**Existing capabilities (verified live or already working today):**

- `game_stats` queryable by any anonymous browser client (composite PK `universe_id, chart_category, scraped_at`; universe_id BIGINT, chart_category TEXT, game_name TEXT, current_player_count INTEGER, total_upvotes INTEGER, total_downvotes INTEGER, content_maturity TEXT, genre_l1 TEXT, scraped_at TIMESTAMPTZ — schema verified 2026-12-21, matches AGENTS.md exactly).
- 56 snapshots × 4 categories (2026-12-14 → 2026-12-21, 2h cadence), ~712 distinct games, 212 in 2+ categories, 15 genre_l1 values with no nulls, no null player counts.
- Filtering, ordering, and aggregation the database can do over those fields right now (rankings, deltas between consecutive snapshots, genre distribution, per-game history) — PostgreSQL's job per the architecture.
- Public, anonymous, read-only access; publishable key in app env; `scrape_runs` verified inaccessible to anon.

**Planned capabilities (not yet built or not yet ingestable — do not present as queryable):**

- The dashboard application itself (no app code exists yet).
- Enrichment coverage: `roblox-enrichment` is deployed and all 437 valid game IDs in `game_stats` now have a matching `game_enrichment` row. Five platform lookups returned 404 and two rows have no enrichment fields, so the UI distinguishes unavailable data from populated enrichment without hiding chart statistics.
- Anything requiring data the pipeline does not produce (e.g. revenue/robux figures, playtime duration, session data, player retention) — out of scope unless the scraper grows it.

**Standing constraints:**

- A game may appear in more than one chart category — never assume single-category membership.
- History begins 2026-12-13/14; shallow early history is the intended early state of a long-term archive (user decision), not a bug.
- No changes to scraper workflows, database schemas, policies, Edge Functions, or scraper without explicit approval; if more database information is needed, ask first.
- The dashboard is a separate application from the scraper.

## User Workflows

Confirmed primary workflows (from user answers; detail deferred to UX planning):

1. **Scan the charts.** Land, pick a chart category, read current rankings with the real numbers (player count, votes) immediately visible — the "now" view with substance Roblox's page lacks.
2. **See what changed.** Compare against the previous snapshot(s): movers, gainers, drop-offs since the last scrape.
3. **Track over time.** Select a range (default 7 days; 24h/30d/all available) to see how rankings, player counts, and votes moved across the window.
4. **Research a game / genre.** Drill from a row into a game's history across categories; filter or aggregate by genre to study which genres are rising. (Genre drill-down uses genre_l1 today; genre_l2 waits on ingestion.)

## Analytical Questions

The dashboard should let a developer answer, with real data only:

1. Which games are on which charts right now, and what are the actual numbers behind their position (players, upvotes, downvotes, maturity, genre)?
2. What moved since the last scrape — who entered, exited, gained, or fell, and by how much?
3. How has a specific game performed over the selected window — player-count trajectory, vote growth, chart presence across categories?
4. Which genres are rising or fading across the charts over time?
5. How does the top of a chart differ from its tail (player-count spread, vote ratios)?
6. How do the four categories relate — how much do their memberships overlap, and how does a game behave differently on each?

Questions the data cannot answer today (recorded so they are not silently promised): anything per-platform, subgenre-level, revenue-based, or older than 2026-12-13.

## Open Decisions

- Exact range options and defaults beyond "7-day default selected" (e.g. whether 24h appears given 2h cadence) — UX planning.
- How movers/deltas are computed and displayed (vs previous snapshot vs range start) — UX planning.
- Per-game detail surface (dedicated page vs expandable view) — UX/information architecture.
- Genre analytics depth on day one (filter-level vs dedicated view) — UX planning.
- Whether game_name or universe_id is the canonical identity in URLs and search — UX planning; note names change and collide, universe_id does not.
- Data freshness indicator expectations (what "last updated" should show and how stale data is communicated) — UX planning.

## Brand Commitments

Name in use: "Roblox Analytics" (AGENTS.md). No logo, voice, or visual identity established.

## Evidence on Hand

- Live database verified 2026-12-21: 21,751 rows in `game_stats`, 56 snapshots × 4 categories, 15 genres, 0 null player counts; `scrape_runs` confirmed anon-blocked.
- 9 timestamped JSON snapshots × 4 categories of real scraped data (`scraperLogic/data/*/roblox-data-*.json`) as raw-format evidence.
- ~238 universe IDs with genre_l1/genre_l2 and platform flags in CSVs (enrichment source, pending ingestion).
- AGENTS.md: database schema, security model, architecture decisions.

## Product Principles

1. **Show the numbers, not just the rank.** Every visible claim is backed by actual data; no decoration standing in for metrics.
2. **Time is the product.** Every view should connect the present to the historical record — a "now" number without its history is half the value.
3. **Trust through provenance.** Real scraped data only; never invent, estimate, or display a metric the pipeline doesn't produce.
4. **Built for developers doing research.** Precise, scannable, data-dense surfaces over marketing gloss.

## Accessibility & Inclusion

Public, anonymous dashboard. No formal standard established yet; data-dense tables and charts must stay legible and keyboard-navigable.
