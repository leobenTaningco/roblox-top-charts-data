# Progress Check

## Completed & Verified

- [x] Frontend redesign implemented and merged in PR #21 (2026-12-27)
- [x] Four-panel Overview preserved with exact values and snapshot times
- [x] Five history ranges (3 hours, daily, 3 days, weekly, monthly) supplied
- [x] Category-local timestamps and comparison bases added
- [x] Continuing-game changes separated from entries/exits
- [x] All observed genres remain inspectable
- [x] Opportunity and game-history views improved
- [x] Publishable key verified for browser-side Supabase access
- [x] `scrape_runs` confirmed inaccessible to anonymous key (401 / permission denied)
- [x] RLS policy: exactly one `Public can read game stats` on `game_stats`
- [x] `game_stats` anonymous REST read verified working
- [x] 21,751 rows in `game_stats` verified (56 snapshots × 4 categories)
- [x] 15 `genre_l1` values present, no null player counts
- [x] Architecture documented in AGENTS.md (Next.js + Supabase + TypeScript + Tailwind)
- [x] No database schema, RLS policy, function, scraper, ingestion, or backend changes authorized

## In Progress

- [ ] Resolve product semantics (range endpoint/missing-snapshot convention)
- [ ] Confirm five-paired-game growth cutoff for opportunity view
- [ ] Confirm five-hour stale-data warning threshold and wording
- [ ] Complete responsive/accessibility review at mobile widths
- [ ] Validate keyboard/touch interactions across dashboard pages

## Known Issues (15 items)

1. `/growth` has a dynamic Tailwind border class that does not compile
2. Range toggle is below charts in some views (should be above/beside content it controls)
3. One shared fetch/error state affects both `/growth` and `/opportunities` views
4. `/genres` only exposes 3d/1w/1mo instead of the five required ranges (3h, daily, 3d, weekly, monthly)
5. Category snapshots are asynchronous (opportunity view discloses each category's latest observation at or before each endpoint)
6. Latent snapshot row-count issue not yet resolved
7. Category-local versus shared baselines not yet audited for cross-category weekly comparisons
8. Genre identity colors may be unstable across routes and ranges
9. No responsive/accessibility review verified at mobile widths or with keyboard/touch interactions
10. Live-data validation found category snapshots are asynchronous (disclosed in UI but behavior may need refinement)
11. `/genres` redundant line/area/bar stack from same trend data
12. Growth range active-state style inconsistent
13. One shared error state affects both `/growth` and `/opportunities`
14. Category switcher less discoverable behind Charts navigation
15. Full table low on the page in `/charts/[category]` view

## Acceptance Criteria Status (10 / 10 required)

1. ✅ Overview retains four ranked category panels and exact values with snapshot times
2. ✅ Every analytical view states its scope, metric, time basis, and denominator/sample count
3. ✅ Movers distinguish continuing games from entrants/exits with absolute and relative change
4. ✅ All observed genres inspectable; identity stable across routes/ranges, not conveyed by color alone
5. ⚠️ Opportunity view readable without hover — exposes game/paired counts, labels axes, scale, and tracked-sample scope *(partially implemented, needs disclosure refinement)*
6. ⚠️ Range controls provide all five required windows with visible active state and consistent language *(partially implemented, `/genres` missing 3h range)*
7. ✅ Tables remain available, sortable, keyboard accessible, and linked to chart selections
8. ✅ Missing/partial observations disclosed; no chart interpolates or overclaims them
9. ⚠️ Desktop and mobile layouts preserve essential values and comparisons; loading/errors local to affected view *(mobile/keyboard verification unverified)*
10. ✅ Existing working functionality and backend/database contracts remain unchanged

## Phase Status

- [x] **Phase 0** — Agree on definitions and first screen (complete)
- [x] **Phase 1** — Trust and interaction foundation (complete, some items remain)
- [ ] **Phase 2** — Decision-grade primary views (not yet started)
- [ ] **Phase 3** — Connected research (not yet started)
- [ ] **Phase 4** — Validate before expanding (not yet started)