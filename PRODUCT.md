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

## Approved Dashboard Experience Specification

The approved product and UI redesign direction is documented in [DASHBOARD_REDESIGN_CRITIQUE_AND_STRATEGY.md](docs/archive/DASHBOARD_REDESIGN_CRITIQUE_AND_STRATEGY.md). That document is the source of truth for dashboard philosophy, information architecture, visualization, interaction, exclusions, and acceptance criteria. This file remains the source of product context and data facts; `AGENTS.md` remains authoritative for architecture, database, and security constraints. The frontend redesign has been implemented; this product specification does not authorize database or data-pipeline changes.

## Dashboard Redelivery and Next Steps

The approved frontend redesign was implemented and merged to `main` in [PR #21](https://github.com/leobenTaningco/roblox-top-charts-data/pull/21) on 2026-12-27. It preserves the four-panel Overview and existing routes, adds clearer category-local timestamps and comparison bases, separates continuing-game changes from entries/exits, supplies the five history ranges with a weekly default, keeps all observed genres inspectable, and improves the opportunity and game-history views. A live-data validation found category snapshots are asynchronous; the opportunity view therefore selects and discloses each category's latest observation at or before each endpoint instead of requiring an identical timestamp.

The implementation was frontend-only: no database schema, RLS policy, function, scraper, ingestion, or backend changes. Local `.env` files are ignored and are not part of the PR.

Recommended follow-up, in order:

1. **Resolve product semantics:** confirm the range endpoint/missing-snapshot convention across views, whether the existing five-paired-game growth cutoff should remain, and the five-hour stale-data warning threshold and wording. Current behavior is disclosed in the UI; do not silently change it.

2. **Complete responsive/accessibility review:** validate key pages at mobile widths and with keyboard/touch interactions. Desktop browser viewport emulation was unavailable during the implementation check, so this remains unverified.

3. **Run task-based product review:** ask Roblox developers to scan the four charts, identify continuing movers versus entries/exits, compare genres, and investigate a game; use findings to prioritize follow-up changes.

4. **Consider deferred connected-research work only when prioritized:** shareable range/filter state and richer peer/history research remain possible improvements, not commitments or required gaps in the delivered redesign.

Do not treat these follow-ups as authorization to change the database or ingestion pipeline; those still require separate follow-ups.

## Positioning

The long-term statistical archive of the Roblox charts. Neighboring products (Roblox's charts page, top-games lists) show only current rank and title. This is the only product tracking per-game player counts, vote totals, maturity, and genres across four chart categories on a 2-hour cadence — and the only one keeping that history.

## Operating Context

Data is produced by the existing scraper (`scraperLogic/`, separate from this app): GitHub Actions run every 2 hours since 2026-12-13; a Supabase Edge Function variant writes raw responses into `scrape_runs`. Chart categories: top-trending, up-and-coming, top-playing-now, top-earning. The dashboard reads from Supabase directly with the publishable key.

### Confirmed product decisions (user answers, 2026-12-21)

- **First-screen jobs:** scan the four chart categories with current rankings and numbers visible immediately, **and** see what changed since each category's previous observed snapshot (movers, gainers, drop-offs). Both jobs belong on the first screen.
- **Time handling:** data views expose 3 hours, daily, 3 days, weekly, and monthly ranges. The previously confirmed 7-day default remains; label actual endpoints and comparison basis.
- **Feel:** professional, information-dense research tooling—not minimalist or marketing-oriented. Keep useful details and tables, but make them scannable with clear hierarchy; no hero sections, feature pitches, or CTAs.
- **Data scope:** genre and platform details from `game_enrichment` are optional and may be partial. Chart entries remain visible when enrichment is pending or unavailable.

### Verified Supabase infrastructure (connection tested 2026-12-21)

Project `cknnqoeewcoukcbtscdt` (https://cknnqoeewcoukcbtscdt.supabase.co). The dashboard connects browser-side via Supabase JS with the publishable key — no separate backend. Verified live:

- `game_stats` (21,751 rows, RLS on): 56 snapshots × 4 categories, 2026-12-14 14:21 UTC → 2026-12-21 12:00 UTC, 2-hour cadence. ~712 distinct games; 212 appear in more than one category. 15 `genre_l1` values present (Simulation 177, Survival 53, Action 45, …), no nulls. Per-snapshot category size ~97–98 rows. No null player counts.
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

**Data availability boundaries (do not present unsupported or partial data as complete):**

- Enrichment coverage: `roblox-enrichment` is deployed and a prior check found matching rows for 437 valid game IDs in `game_stats`. Five platform lookups returned 404 and two rows had no enrichment fields in that check. Treat enrichment as optional and potentially partial; distinguish unavailable data from populated enrichment without hiding chart statistics.
- Anything requiring data the pipeline does not produce (e.g. revenue/robux figures, playtime duration, session data, player retention) — out of scope unless the scraper grows it.

**Standing constraints:**

- A game may appear in more than one chart category — never assume single-category membership.
- History begins 2026-12-13/14; shallow early history is the intended early state of a long-term archive (user decision), not a bug.
- No changes to scraper workflows, database schemas, policies, Edge Functions, or scraper without explicit approval; if more database information is needed, ask first.
- The dashboard is a separate application from the scraper.

## User Workflows

Confirmed primary workflows (from user answers; detail deferred to UX planning):

1. **Scan the charts.** Land, pick a chart category, read the latest observed player-count ordering with real numbers (player count, votes) immediately visible — the view with substance Roblox's page lacks.
2. **See what changed.** Compare against each category's previous observed snapshot: movers, gainers, and games no longer present in that category.
3. **Track over time.** Select among the five required ranges (default 7 days) to see how rankings, player counts, and votes moved across the observed window.
4. **Research a game / genre.** Drill from a row into a game's history across categories; filter or aggregate by genre to study which genres are rising. `genre_l1` is available in chart data; `genre_l2` depends on optional enrichment coverage.

## Analytical Questions

The dashboard should let a developer answer, with real data only:

1. Which games are present in each chart's latest observed snapshot, and what are the actual numbers behind their player-count ordering (players, upvotes, downvotes, maturity, genre)?
2. What changed since each category's previous observed snapshot — who entered or exited that category, and how did continuing games move?
3. How has a specific game performed over the selected window — player-count trajectory, vote growth, chart presence across categories?
4. Which genres are rising or fading across the charts over time?
5. How does the top of a chart differ from its tail (player-count spread, vote ratios)?
6. How do the four categories relate — how much do their memberships overlap, and how does a game behave differently on each?

Questions the data cannot answer today (recorded so they are not silently promised): anything per-platform, subgenre-level, revenue-based, or older than 2026-12-13.

## Remaining Product Decisions

- Confirm whether the delivered per-view endpoint behavior should be standardized: views use observed category-local or matched-cohort endpoints as disclosed; always show actual timestamps and never interpolate missing observations.
- Confirm whether the delivered minimum of five paired games for opportunity-view relative-growth color should remain. The paired count is shown and the growth color is withheld below the threshold.
- Confirm whether the existing five-hour stale-data warning threshold and wording should remain; category-specific freshness timestamps are shown.

These are product-owner decisions, not blockers to the merged redesign. Until confirmed, preserve and disclose current behavior rather than silently changing the comparison or warning rules.

The approved specification settles the existing route structure: keep the dedicated game detail page and the Genres research route. Use `universe_id` as stable game identity in links; `game_name` is the display label.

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
