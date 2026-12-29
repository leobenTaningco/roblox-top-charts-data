# Product Purpose

## Vision and Mission

**Vision:** A historical analytics dashboard for Roblox chart data that makes visible what Roblox's own charts page hides: player counts, upvote/downvote totals backing trending status, historical player counts over time, and genres.

**Mission:** Enable Roblox developers to answer "how is this game actually performing over time?" with real data. The dashboard is a historical analytics archive tracking per-game player counts, vote totals, maturity, and genres across four chart categories on a 2-hour cadence.

## Product Philosophy

- Show the numbers, not just the rank. Every visible claim is backed by actual data; no decoration standing in for metrics.
- Time is the product. Every view should connect the present to the historical record — a "now" number without its history is half the value.
- Trust through provenance. Real scraped data only; never invent, estimate, or display a metric the pipeline doesn't produce.
- Built for developers doing research. Precise, scannable, data-dense surfaces over marketing gloss.

## Confirmed Product Decisions (User Answers, 2026-12-21)

### First-Screen Jobs
- **Scan the charts.** Land, pick a chart category, read the latest observed player-count ordering with real numbers (player count, votes) immediately visible — the view with substance Roblox's page lacks.
- **See what changed.** Compare against each category's previous observed snapshot: movers, gainers, and games no longer present in that category. Both jobs belong on the first screen.

### Time Handling
- Data views expose 3 hours, daily, 3 days, weekly, and monthly ranges. The previously confirmed 7-day default remains; label actual endpoints and comparison basis.

### Feel
- Professional, information-dense research tooling — not minimalist or marketing-oriented. Keep useful details and tables, but make them scannable with clear hierarchy; no hero sections, feature pitches, or CTAs.

### Data Scope
- Genre and platform details from `game_enrichment` are optional and may be partial. Chart entries remain visible when enrichment is pending or unavailable.

## Operating Context

**Data Production:** GitHub Actions run the scraper every 2 hours since 2026-12-13; a Supabase Edge Function variant writes raw responses into `scrape_runs`. Chart categories: top-trending, up-and-coming, top-playing-now, top-earning. The dashboard reads from Supabase directly with the publishable key.

**Verified Infrastructure** (connection tested 2026-12-21):
- Project `cknnqoeewcoukcbtscdt` — dashboard connects browser-side via Supabase JS with the publishable key; no separate backend.
- `game_stats` (21,751 rows, RLS on): 56 snapshots × 4 categories, 2026-12-14 14:21 UTC → 2026-12-21 12:00 UTC, 2-hour cadence. ~712 distinct games; 212 appear in more than one category. 15 `genre_l1` values present (Simulation 177, Survival 53, Action 45, …), no nulls. Per-snapshot category size ~97–98 rows. No null player counts.
- `scrape_runs` (228 rows, RLS on): confirmed inaccessible to the anonymous key (401 / permission denied) — stays private, never queried by the dashboard.
- RLS policies: exactly one — `Public can read game stats` (SELECT, anon) on `game_stats`. Nothing to add or change.
- Anonymous REST read of `game_stats` with the publishable key verified working.
- Publishable key available for the app's env config; never the service-role key.

## Standing Constraints

- A game may appear in more than one chart category — never assume single-category membership.
- History begins 2026-12-13/14; shallow early history is the intended early state of a long-term archive, not a bug.
- No changes to scraper workflows, database schemas, policies, Edge Functions, or scraper without explicit approval.
- The dashboard is a separate application from the scraper.

## User Workflows (Confirmed Primary)

1. **Scan the charts.** Land, pick a chart category, read the latest observed player-count ordering with real numbers immediately visible.
2. **See what changed.** Compare against each category's previous observed snapshot: movers, gainers, and games no longer present in that category.
3. **Track over time.** Select among the five required ranges (default 7 days) to see how rankings, player counts, and votes moved across the observed window.
4. **Research a game / genre.** Drill from a row into a game's history across categories; filter or aggregate by genre to study which genres are rising. `genre_l1` is available in chart data; `genre_l2` depends on optional enrichment coverage.

## Analytical Questions the Dashboard Should Answer

1. Which games are present in each chart's latest observed snapshot, and what are the actual numbers behind their player-count ordering (players, upvotes, downvotes, maturity, genre)?
2. What changed since each category's previous observed snapshot — who entered or exited that category, and how did continuing games move?
3. How has a specific game performed over the selected window — player-count trajectory, vote growth, chart presence across categories?
4. Which genres are rising or fading across the charts over time?
5. How does the top of a chart differ from its tail (player-count spread, vote ratios)?
6. How do the four categories relate — how much do their memberships overlap, and how does a game behave differently on each?

## Questions the Data Cannot Answer (Recorded So They Are Not Silently Promised)

- Anything per-platform, subgenre-level, revenue-based, or older than 2026-12-13.

## Brand Commitments

- Name in use: "Roblox Analytics" (AGENTS.md). No logo, voice, or visual identity established yet.

## Product Principles

1. **Show the numbers, not just the rank.** Every visible claim is backed by actual data; no decoration standing in for metrics.
2. **Time is the product.** Every view should connect the present to the historical record.
3. **Trust through provenance.** Real scraped data only; never invent, estimate, or display a metric the pipeline doesn't produce.
4. **Built for developers doing research.** Precise, scannable, data-dense surfaces over marketing gloss.

## Evidence on Hand

- Live database verified 2026-12-21: 21,751 rows in `game_stats`, 56 snapshots × 4 categories, 15 genres, 0 null player counts; `scrape_runs` confirmed anon-blocked.
- ~238 universe IDs with genre_l1/genre_l2 and platform flags in CSVs (enrichment source, pending ingestion).
- AGENTS.md: database schema, security model, architecture decisions.
- 9 timestamped JSON snapshots × 4 categories of real scraped data (`scraperLogic/data/*/roblox-data-*.json`) as raw-format evidence.

## Accessibility & Inclusion

- Public, anonymous dashboard. No formal standard established yet; data-dense tables and charts must stay legible and keyboard-navigable.