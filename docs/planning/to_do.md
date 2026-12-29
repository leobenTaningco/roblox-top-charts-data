# To-Do / Next Steps

## High Priority (Must Complete Before Phase 2)

1. **Fix `/genres` range controls** — Add all five mandated ranges (3 hours, daily, 3 days, weekly, monthly). Currently only exposes 3d/1w/1mo. Range control must be above content with visible active state.

2. **Fix `/growth` Tailwind border class** — Dynamic border class does not compile. Must compile correctly or be replaced with static class.

3. **Fix shared error state** — Both `/growth` and `/opportunities` share one error state; should be independent per view.

4. **Standardize range labels** — Use consistent labels: "3 hours," "Daily," "3 days," "Weekly," "Monthly" across all charts.

## Medium Priority (Should Complete Before Phase 3)

5. **Complete responsive/accessibility review** — Validate key pages at mobile widths and with keyboard/touch interactions. Desktop emulation was unavailable; this remains unverified.

6. **Fix range toggle placement** — Move range toggle above or beside the content it controls (currently below in some views like `/growth`).

7. **Resolve genre identity instability** — `tokens.ts` promises identity-based genre hues, but some chart assignments use rank or changing subset. Create one stable global genre-to-color mapping with text labels.

8. **Audit category-local vs shared baselines** — Before presenting cross-category weekly comparisons, audit whether baselines are category-local or shared.

9. **Refine opportunity matrix disclosure** — Ensure opportunity view states its scope, metric, time basis, and denominator/sample count where relevant. Growth color should be withheld below five-paired-game threshold.

10. **Localize loading/error states** — Make failures local so one query failure does not blank unrelated views.

## Low Priority (Nice to Have / Phase 3+)

11. **Add game chart-presence history** — Observed entry/exit markers across categories; avoid duplicating identical category player lines.

12. **Add game-vs-genre comparison** — Optional view on clearly disclosed matched/indexed basis.

13. **Make range/filter state shareable** — Preserve range and filter state in URL where practical so research views can be shared or refreshed.

14. **Add persistence for movers** — After observation window and missing-snapshot behavior are defined.

15. **Run task-based product review** — Ask Roblox developers to scan four charts, identify continuing movers vs entries/exits, compare genres, and investigate a game; use findings to prioritize follow-up changes.

## Acceptance Criteria Verification (Before Phase 2)

- [ ] All five history ranges available on relevant charts with visible active state and range label
- [ ] Tables remain available, sortable, readable, and connected to chart selections
- [ ] No chart calls player-count order an official Roblox rank, `Top Earning` revenue, tracked charts the whole market, or entry a measured zero-to-current gain
- [ ] Continuing-game growth shows both absolute and relative change when mathematically defined; entrants and exits are separated
- [ ] Every genre keeps the same identity across routes and ranges, and all critical chart identities are available without hover
- [ ] Desktop and mobile layouts preserve essential values and comparisons

## Next Immediate Action

**Start with item #1: Fix `/genres` range controls to expose all five mandated ranges (3 hours, daily, 3 days, weekly, monthly) with consistent labels and visible active state.**