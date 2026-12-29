# Dashboard Goals and Checklist

## Approved Dashboard Experience Specification (from docs/archive/DASHBOARD_REDESIGN_CRITIQUE_AND_STRATEGY.md)

The approved product and UI redesign direction is the source of truth for dashboard philosophy, information architecture, visualization, interaction, exclusions, and acceptance criteria.

## Five Mandated History Ranges

Every relevant chart must expose all five required windows with a visible active state and range label:
- 3 hours
- Daily
- 3 days
- Weekly
- Monthly

**Requirement:** `/genres` must include all five mandated history windows. Use one consistent range control, place it above the content it controls, and show active state.

## Visualization Requirements (Summary)

### Overview / Category Panels
- Keep the four ranked category panels as the first-screen anchor
- Each category panel must display exact player and vote counts with visible snapshot time
- Add subtle scale cues alongside exact counts for magnitude scanning

### Movers and Growth
- Replace single mixed-basis ranking with explicit absolute and percent change, baseline size, category, interval
- Separate entrants/exits from continuing-game growth; never include entrants in continuing-game growth rankings
- Show both absolute delta and percent change when baseline is nonzero
- Add a sortable exact-value table for research depth

### Genre Views
- Make all 15 observed `genre_l1` values inspectable
- Prefer one primary trend view plus a detailed sortable table
- Provide a clearly labeled absolute/share mode where it answers a distinct question
- Remove redundant/raw stacked-area duplicates; keep one all-genre trend view

### Concentration
- Lead with plain-language tracked-sample shares ("top game share," "top three share") and denominator first
- Keep HHI as a secondary, defined statistic if retained (not as primary user-facing concept)
- Do not import generic legal concentration thresholds as if they were Roblox-market truth

### Opportunity Matrix
- Repair with direct labels, logarithmic scaling where values span orders of magnitude, clearly labeled axes/quadrants
- Continuous growth values, visible game count/paired sample
- Name it "tracked-chart genre demand and competition," not a commercial prediction
- Pair with a sortable table

### Game Detail
- Preserve the 12-stat header with grouped bands: identity, performance, provenance
- Add a delta with its actual comparison interval to current players
- Keep full stat set in responsive layout
- Offer an indexed peer comparison as an optional view

## Interaction Requirements

### Range Controls
- Provide the five required history windows on relevant charts
- Put each range control beside or above the content it controls
- Show its selected state with consistent labels
- Give unrelated charts independent ranges
- Preserve range and filter state in shareable URLs where practical

### Sorting and Filtering
- Provide sorting, search, and purposeful filters for category, `genre_l1`, and maturity where they improve a real task
- Avoid filters that add complexity without a user question
- Keep global search and table-to-game navigation available across the dashboard

### Chart/Table Linkage
- Link chart focus to table rows and provide keyboard/touch alternatives to hover
- Keep exact values and genre names directly available without hover as the primary means of identification
- Provide sortable tables, direct chart labels, and chart/table selection linkage

### Error and Loading States
- Make failures local — a failed data view should not unnecessarily blank unrelated charts
- Provide explicit loading, empty, stale, and error states
- Treat mobile as a compact research surface, not a pared-down marketing page: keep exact numbers, labels, and key comparisons available

## Acceptance Criteria (All Must Pass)

1. Overview retains all four ranked category panels and exact values, with each category's snapshot time visible
2. Every analytical view states its scope, metric, time basis, and denominator/sample count where relevant
3. Movers distinguish continuing games from entrants/exits and show absolute plus relative change when defined; no entrant is compared to an invented zero baseline
4. All observed genres remain inspectable; genre identity is stable across routes/ranges and not conveyed by color alone
5. The opportunity view is readable without hover, exposes game/paired counts, and labels axes, scale, and tracked-sample scope
6. Range controls provide all five required windows, a visible selected state, consistent language, and independent state for unrelated charts
7. Tables remain available, sortable, keyboard accessible, and linked to chart selections
8. Missing/partial observations and optional enrichment are disclosed; no chart interpolates or overclaims them
9. Desktop and mobile layouts preserve essential values and comparisons; chart loading/errors stay local to the affected view
10. Existing working functionality and backend/database contracts remain unchanged unless separately approved

## Remaining Product Decisions (To Confirm)

- Confirm exact rolling-window endpoint and missing-snapshot behavior; display actual observed timestamps regardless of the choice
- Confirm whether the existing minimum of five paired games for opportunity-view relative-growth color should remain; the paired count is shown and growth color is withheld below the threshold
- Confirm whether the existing five-hour stale-data warning threshold and wording should remain; category-specific freshness timestamps are shown in all cases

## Prioritized Redesign Proposal Phases

### Phase 0 — Agree on Definitions and First Screen
- Confirm the product vocabulary: "latest observed snapshot," "previous observed category snapshot," "tracked-chart sample," "matched games," "entered/absent," and "player-count order"
- Select one primary flow for the redesign review: scan charts → identify a challenger → inspect genre/competition → inspect the game's history
- Decide which summary comparisons belong on Overview versus Research. Keep the four chart lists as the first-screen anchor.

### Phase 1 — Trust and Interaction Foundation
- Standardize category-specific freshness, endpoint labels, range terminology, and sample counts
- Ensure all chart range controls expose 3 hours, daily, 3 days, weekly, and monthly; fix the invisible selected state on Growth
- Make stable genre colors a single identity mapping and add text labels so color is never the only identifier
- Separate entrants/exits from matched player growth and disclose baseline, current count, and comparison time
- Review the latent snapshot row-count issue before using row counts in UI; audit category-local versus shared baselines before presenting cross-category weekly comparisons

### Phase 2 — Decision-Grade Primary Views
- Keep the four overview ranked panels; add restrained player-scale cues and improve cross-category navigation
- Replace the single movers ranking with one joint absolute/relative view and a sortable exact-value table; keep entrants/exits as separate events
- Replace the Genres page's redundant line/area/bar stack with one all-genre trend view and its table twin
- Repair the opportunity matrix with direct labels, disclosed scales, sample counts, readable growth magnitude, and explicit tracked-sample wording
- Refine game and genre growth to show baseline/current values, the tracked-cohort reference, and paired counts

### Phase 3 — Connected Research
- Add game chart-presence history and observed entry/exit markers; avoid duplicating identical category player lines
- Add optional game-vs-genre comparison on a clearly disclosed matched/indexed basis
- Make range and selection state shareable where appropriate, and connect chart focus to table rows
- Add persistence for movers only after the observation window and missing-snapshot behavior are defined

### Phase 4 — Validate Before Expanding
- Test representative user tasks: scan a category, find a rising challenger, compare two genres, assess tracked competition, and inspect a game's chart history
- Test large/small baselines, newly entered games, games in multiple categories, missing/uneven snapshots, partial genre enrichment, and small paired samples
- Verify desktop and mobile density, keyboard/touch access, chart labels, table sorting, error states, query volume, and data consistency
- Revisit lower-priority views only after the primary tasks work; do not add speculative analytics to fill empty space

## Delivered Redesign (PR #21, merged 2026-12-27)

The approved frontend redesign was implemented and merged to main in PR #21 on 2026-12-27. It preserves the four-panel Overview and existing routes, adds clearer category-local timestamps and comparison bases, separates continuing-game changes from entries/exits, supplies the five history ranges with a weekly default, keeps all observed genres inspectable, and improves the opportunity and game-history views.

**This was frontend-only:** no database schema, RLS policy, function, scraper, ingestion, backend, or dependency changes.

## Known Issues and Incomplete Work

- `/growth` currently has a dynamic Tailwind border class that does not compile
- Range toggle is below charts in some views (should be above or beside content it controls)
- One shared fetch/error state affects both `/growth` and `/opportunities` views (should be independent)
- `/genres` only exposes 3d/1w/1mo despite the five-range project requirement (needs 3h, daily, 3d, weekly, monthly)
- Category snapshots are asynchronous; the opportunity view selects and discloses each category's latest observation at or before each endpoint instead of requiring an identical timestamp
- Latent snapshot row-count issue not yet resolved (counts may be used incorrectly in UI)
- Category-local versus shared baselines not yet audited for cross-category weekly comparisons
- Genre identity colors may be unstable across routes and ranges (tokens.ts promises identity-based hues but some chart assignments use rank or changing subsets)
- No responsive/accessibility review verified at mobile widths or with keyboard/touch interactions (unverified)
- Live-data validation found category snapshots are asynchronous (disclosed in UI but behavior may need refinement)

## Phase 0-4 Decisions Not Yet Authorized

- Do not treat these follow-ups as authorization to change the database or ingestion pipeline; those still require separate approval
- Do not claim or estimate revenue/Robux, retention, playtime, DAU/MAU, official Roblox rank, all-market share, or causal reasons for player changes
- Do not treat `Top Earning` membership as a revenue value, chart entry as a new Roblox launch, or category absence as game shutdown
- Do not present tracked-chart demand/competition as a commercial opportunity score or forecast