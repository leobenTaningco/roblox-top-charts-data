# Roblox Analytics Dashboard: Approved Product Specification and Design Rationale

**Review date:** 2026-12-26
**Status:** Approved specification; frontend redesign implemented and merged in [PR #21](https://github.com/leobenTaningco/roblox-top-charts-data/pull/21) on 2026-12-27.
**Scope:** Product, visualization, and interaction requirements plus their research rationale. The implementation was frontend-only; no database, scraper, ingestion, or backend changes were made. See `PRODUCT.md` for delivery details and follow-up decisions.

## Approved product specification

This specification is the source of truth for the dashboard's approved product and UI redesign direction. `PRODUCT.md` remains authoritative for product context and data facts; `AGENTS.md` remains authoritative for architecture, database, and security constraints. If a visualization recommendation conflicts with those constraints, the constraints take precedence.

### Product philosophy

- Build a professional, information-dense Roblox market-research terminal, not a minimalist marketing website.
- Help developers scan the four tracked charts quickly, then investigate a game, genre, or movement without losing context.
- Show exact numbers and the comparisons behind them. Time, sample scope, and data provenance are part of the product—not footnotes.
- Use density with hierarchy: clear headings, aligned values, meaningful labels, concise annotations, and compact research views. Do not remove useful data merely to create whitespace.
- Follow Impeccable's product-first design principles: deliberate typography and hierarchy, purposeful data color, clear interaction feedback, accessibility, and no generic hero/CTA/card-driven SaaS treatment.

### Product goals

1. Make each chart's latest observed games and exact player/vote values immediately scannable.
2. Reveal meaningful player movement while distinguishing continuing games from category entries and exits.
3. Let users compare genre demand, tracked competition, and concentration without hiding smaller genres or overstating the sample.
4. Let users investigate a game's performance over time, chart presence, and relevant tracked peers.
5. Preserve the existing routes, tables, search paths, and working behavior while improving their clarity and connections.

### Global design rules

1. **State scope before interpretation.** Label views as tracked-chart data and identify the category or cohort. Never imply full Roblox-market coverage.
2. **State time and comparison basis.** Show actual snapshot/endpoint times and whether a value is a snapshot, previous-category-snapshot delta, rolling-window change, or matched-cohort comparison.
3. **Keep exact values visible.** Bars, dots, heatmaps, and colors supplement numbers; they do not replace them.
4. **Separate unlike events.** Continuing-game movement, entries, and exits are distinct. Do not rank an entrant's full current player count as if it were measured growth from zero.
5. **Use honest scales.** Label linear/log choices and denominators. Do not let a compressed axis conceal the long tail.
6. **Keep identity stable.** A genre keeps the same color across routes and ranges; labels, patterns, or markers must make identity available without color or hover.
7. **Prefer one primary view plus a detailed table.** Remove duplicate encodings of the same question, not data. Use filters, selection, and drill-downs for secondary perspectives.
8. **Do not hide the tail by default.** Top-N views may aid scanning, but provide an all-genre or full-list path and disclose omitted items.
9. **Retain research utility.** Keep sortable, readable tables and connect them to charts. Avoid turning the experience into a showcase of decorative visualizations.
10. **Use restrained, consistent visual semantics.** Movement, category identity, warnings, freshness, and focus colors must have stable meanings and use the existing design tokens.
11. **Make failures local.** A failed data view should not unnecessarily blank unrelated charts. Provide explicit loading, empty, stale, and error states.
12. **Design for touch, keyboard, and small screens.** Hover may add detail but cannot be the only way to identify a mark or read a value. Keep the essential numbers and comparison basis available at narrow widths.

### Information architecture

- **Overview:** four category panels, clearly stamped with category-specific snapshot times; concise movement context; entry/exit distinction; overlap summary explicitly scoped to latest available category snapshots.
- **Charts:** category navigation and full chart detail, with movement lists, history, and the complete sortable table retained.
- **Research:** Genres, Growth, and Opportunities grouped together while keeping their existing URLs.
- **Game detail:** reached from global search and chart/table rows; focuses on game performance, observed chart presence, and peer context.
- Category routes must remain directly discoverable. Do not replace the first-screen chart scan with a membership matrix.

### Visualization requirements

- **Overview lists:** keep the ranked-list backbone and add a subtle scale cue alongside exact counts.
- **Movers and growth:** expose baseline, current value, absolute change, relative change when defined, category, interval, and persistence only when its observation window is explicit. Keep entries/exits separate.
- **Genres:** make all 15 observed `genre_l1` values inspectable. Use one primary trend view plus a table; provide a clearly labeled absolute/share mode where it answers a distinct question. Remove the unreadable raw stacked-area duplicate.
- **Concentration:** lead with plain-language top-game/top-three share and the tracked denominator; HHI may be a secondary explained measure.
- **Opportunities:** retain the demand/competition question, but use direct labels, readable scale, visible sample counts, disclosed boundaries, and measured growth context. It describes the tracked sample; it does not predict commercial success.
- **Game detail:** preserve the player-history line and exact table; surface observed chart entry/exit events and presence without duplicating identical category series.
- **Genre and category tables:** retain all exact values, visible sort state, and accessible table twins. Sorting/search should complement—not replace—the chart.

### Interaction requirements

- Provide the five required history windows on relevant charts: **3 hours, daily, 3 days, weekly, monthly**. The previously confirmed 7-day default remains unless the product owner changes it.
- Put each range control beside or above the content it controls, show its selected state, and use consistent labels.
- Keep independent ranges independent when charts answer unrelated questions (for example, one game's history and the global genre trend).
- Show endpoint timestamps, comparison definitions, and paired/sample counts where relevant. A rolling window is not a guarantee of evenly spaced observations.
- Provide sorting, search, and purposeful filters for category, `genre_l1`, and maturity where they improve a real task. Avoid filters that add complexity without a user question.
- Link chart focus to table rows and provide keyboard/touch alternatives to hover. Keep exact values and genre names directly available.
- Preserve filter/range state in shareable URLs where practical; do not make refresh or sharing silently change the research context.
- Keep global search and table-to-game navigation available across the dashboard.

### Data and metric rules

- Treat values in `game_stats` as observations from the tracked chart categories. A displayed player count is a snapshot, not unique players accumulated over a period.
- Treat player-count order as derived position, not Roblox's official rank.
- Use `universe_id` as stable game identity in links and deduplication; use `game_name` as the display label, since names can change or collide.
- For cross-category comparisons, use aligned snapshot pairs and a disclosed matched cohort, or clearly label category-local timestamps and baselines.
- Expose partial/missing scrape coverage. Do not interpolate absent snapshots or infer that a game disappeared from Roblox from its absence in one chart.
- For percentage change, state the baseline and omit the percentage when the baseline is zero or unavailable.
- Show denominators and sample sizes for genre totals, like ratios, concentration, and growth. Never present these as percentages of all Roblox games or players.
- Optional enrichment fields such as genre L2 or platform support must be marked partial/unavailable when coverage is not established.

### Explicit exclusions

- No application code, database schema, RLS policy, trigger, function, scraper, ingestion, or backend changes are authorized by this specification.
- Do not add a separate backend or new data source.
- Do not claim or estimate revenue/Robux, retention, playtime, DAU/MAU, official Roblox rank, all-market share, or causal reasons for player changes.
- Do not treat `Top Earning` membership as a revenue value, chart entry as a new Roblox launch, or category absence as game shutdown.
- Do not present tracked-chart demand/competition as a commercial opportunity score or forecast.
- Do not replace the application, remove existing working routes, or hide core data for a minimalist aesthetic.
- Do not ship every alternative in the critique. Select the smallest set of views that answers the research tasks with explicit semantics.

### Acceptance criteria

1. Overview retains all four ranked category panels and exact values, with each category's snapshot time visible.
2. Every analytical view states its scope, metric, time basis, and denominator/sample count where relevant.
3. Movers distinguish continuing games from entrants/exits and show absolute plus relative change when defined; no entrant is compared to an invented zero baseline.
4. All observed genres remain inspectable; genre identity is stable across routes/ranges and not conveyed by color alone.
5. The opportunity view is readable without hover, exposes game/paired counts, and labels axes, scale, and tracked-sample scope.
6. Range controls provide all five required windows, a visible selected state, consistent language, and independent state for unrelated charts.
7. Tables remain available, sortable, keyboard accessible, and linked to chart selections.
8. Missing/partial observations and optional enrichment are disclosed; no chart interpolates or overclaims them.
9. Desktop and mobile layouts preserve essential values and comparisons; chart loading/errors stay local to the affected view.
10. Existing working functionality and backend/database contracts remain unchanged unless separately approved.

### Delivery strategy

1. **Definitions and first-screen decisions:** agree on scope/time vocabulary and preserve the four-chart scan as the Overview's anchor.
2. **Trust foundation:** standardize timestamps, ranges, sample labels, genre identity, and entry/exit semantics; audit category-local versus shared baselines before adding comparisons.
3. **Decision-grade views:** improve movers, all-genre comparison, opportunity matrix, and growth views while retaining sortable tables.
4. **Connected research:** add game presence history, peer comparisons, and shareable filters/ranges only after the core comparisons are trustworthy.
5. **Validation:** test representative developer tasks, partial/missing snapshots, small and large baselines, multi-category games, mobile/keyboard access, and query behavior.

The approved frontend redesign has been implemented. This specification remains the source of truth for intended dashboard behavior; it does not authorize database, scraper, ingestion, or backend changes.

### Remaining product decisions

- Confirm exact rolling-window endpoint and missing-snapshot behavior; display actual observed timestamps regardless of the choice.
- Confirm any minimum-baseline or minimum-paired-sample filters only after reviewing their effect on real data; always show sample counts and do not silently suppress small cohorts.
- Confirm the stale-data warning threshold and wording. Per-category freshness timestamps are required in all cases.

## Review rationale

This product should feel like a professional Roblox market-research terminal: information-rich, exact, and easy to compare. Minimalism is not the goal. The current dashboard already has useful raw material—four chart categories, player and vote counts, genre labels, chart membership, and a growing history—but it often makes the reader infer magnitude, scope, or comparison basis.

The redesign should first make the existing evidence trustworthy and legible, then connect it into stronger research workflows. Keep the ranked lists, detailed tables, and historical views. Do not replace them with a sparse landing page or a collection of decorative cards. For each research question, favor **one decisive visualization plus its detailed table twin**, with filters or focused views for the added depth. Do not ship every alternative presented below at once.

The highest-priority changes are:

1. Make sample scope, category snapshot time, interval, and comparison cohort explicit.
2. Separate entrants/exits from continuous player growth; show both absolute and relative change for continuing games.
3. Make the opportunities view readable without hover and resistant to genre-size skew.
4. Show all genres consistently, keep genre identity colors stable, and remove redundant views of the same data.
5. Preserve the information density, working routes, tables, and existing functionality while improving hierarchy and navigation.

## 1. Product and evidence

### Product purpose and users

Roblox developers use the dashboard to research observable demand and competition in the games present in four tracked public chart categories: Top Trending, Up and Coming, Top Playing Now, and Top Earning. The product’s differentiator is historical chart observation, not an estimate of every Roblox game or a forecast of commercial success.

The highest-value user questions are:

- Which games appear in each tracked chart, and what player and vote counts accompany them?
- What changed since the previous observed snapshot in that same category?
- Which games are gaining or losing players, and is the change large in absolute terms, relative to their baseline, or persistent across snapshots?
- How do genre player totals, game counts, and concentration compare within the tracked sample?
- Is a genre gaining players relative to a comparable tracked cohort, or is its total changing because the observed set changed?
- How has one game performed, which charts has it appeared on, and how does its trajectory compare with relevant tracked peers?

### Available data and limits

The existing `game_stats` fields support direct display of `current_player_count`, `total_upvotes`, `total_downvotes`, `content_maturity`, `genre_l1`, `chart_category`, `universe_id`, `game_name`, and `scraped_at`. The code also derives player-count ordering, per-category deltas, chart entries/exits, genre totals, like ratios, medians, overlap, concentration/HHI, and matched-cohort growth from those rows. Derived metrics are acceptable when their scope and formula are disclosed.

`PRODUCT.md` records a **dated baseline verified 2026-12-21**: 21,751 rows, 56 snapshots, roughly 712 distinct games, 212 games appearing in multiple categories, 15 `genre_l1` values, and roughly 97–98 games per category snapshot. These are not verified current counts and should not be presented as live totals without a new measurement.

The following are not supported by the chart data and must not be implied: revenue or Robux, retention, playtime, DAU/MAU, official Roblox rank, all-Roblox-market share, or causal explanations for player movement. `Top Earning` is a chart category, not a revenue field. Genre L2 and platform details depend on optional enrichment and must be clearly marked as partial/unavailable where coverage is not established.

### Important time and cohort semantics

- Each category’s latest snapshot is found independently. Overview panels can therefore represent different timestamps; do not call their combination a single synchronized “now.”
- Category deltas compare a game to the previous observed snapshot **in the same category**. An entry/exit means presence changed between observed category snapshots, not that a game launched, shut down, or disappeared from Roblox.
- The opportunity matrix uses a stronger shared-snapshot pair and matched game cohort. Preserve and disclose its endpoint times and paired count.
- Other genre aggregations and ranking comparisons combine category-local latest snapshots or category-local weekly baselines. They are useful only when presented as such; they are not synchronized market measurements.
- Genre trends may include partial scrape passes and do not interpolate missing observations. Show coverage rather than suggesting a complete continuous series.
- A new chart entrant’s current player count is not an observed increase from zero. Keep entrants separate from continuous deltas and growth rates.
- `getLatestSnapshots()` currently counts rows by timestamp across categories, while `SnapshotInfo.row_count` describes a per-category count. The value is not currently displayed, but must not be used as category size until corrected.

## 2. Existing product and interaction map

| Route | Current content and useful behavior | Main issue |
|---|---|---|
| `/` Overview | Four category top-10 panels; per-category movement and exits; a movers table; a sentence reporting overlap. Category requests fail independently. | Names and counts are readable but relative scale is not; the single mover ranking mixes comparison bases and entrants; overlap uses each category’s latest snapshot. |
| `/charts/[category]` | Category snapshot summary, entered/exited lists, genre trend, and full player-count-ordered table. | Full table is low on the page; category switcher is less discoverable behind Charts navigation; historical and movement context compete for vertical space. |
| `/genres` | Genre endpoint line/area/bar views, genre-combination trend, rankings, concentration view, range toggle. | Repeats one trend dataset in several charts; hides tail genres behind top-6/Other; only exposes 3d/1w/1mo despite the five-range project requirement. |
| `/opportunities` | Demand/competition genre matrix with a table and methodology text. | Bubble identities require hover; linear game-count axis compresses small genres; growth magnitude and sample caveats are not prominent; methodology is repeated. |
| `/growth` | Game growth and genre-vs-market growth views with a shared range control. | Game ranking favors different pathologies depending on absolute or percent ordering; range toggle is below charts and its dynamic Tailwind border class does not compile; one shared fetch/error state affects both views. |
| `/games/[universe_id]` | Twelve-stat header, player history, genre comparison, global genre trend; search and chart rows lead into the page. | Identity, performance, and provenance stats have equal weight; unrelated charts share one range state; category-presence events and peer context are hard to see. |

The main chart and table components reviewed include `CategoryPanel`, `MoversTable`, `ChartMovement`, `GenreTrendChart`, `GenreEndpointCharts`, `GenreInsights`, `GenreConcentrationChart`, `GenreOpportunityMatrix`, `GameGrowthChart`, `GenreGrowthChart`, `GameHistoryChart`, `GenreChart`, and the category chart table. Relevant data semantics live in `frontend/lib/queries.ts` and `frontend/lib/types.ts`; product intent and measured-data limits are documented in `PRODUCT.md` and `AGENTS.md`.

## 3. Visualization critique and alternatives

Alternatives below are genuinely different ways to answer the question, not color or styling variants. They are options to compare during design—not a request to ship all of them. A “keep/refine” verdict means the current structure is useful and should not be rebuilt wholesale.

### 3.1 Overview category lists (`CategoryPanel`, four categories)

**Question:** Which games lead each chart, and how have their counts changed since that category’s previous observed snapshot?
**Verdict:** Keep the ranked-list structure; refine its row encoding. Rank, name, and exact count are essential, but uniform text makes head/tail gaps and player-count scale difficult to scan. Delta numbers do not convey relative significance, and the same game’s presence across the other panels is hard to follow.

**Alternatives**

1. **Ranked rows with in-cell magnitude bars.** Keeps names and exact counts prominent while exposing the distribution. A log/linear switch can help with the several-orders-of-magnitude spread, but must label the scale clearly.
2. **Sparkline rows.** Adds short player trajectories so a large but flat game is distinguishable from a smaller riser. Dense sparklines can become noise, especially for new entries with little history.
3. **Cross-category membership matrix.** Rows are games and columns are categories, showing presence and counts. This reveals overlap directly, but is a poor replacement for the four leaderboards users come to scan; use it as an expandable research view or on game detail.

**Recommendation:** Use exact-count ranked rows with a subtle scale cue. Keep four category panels on the overview. Move deeper overlap inspection to a linked view or game-page presence strip.

### 3.2 Overview movers (`MoversTable`)

**Question:** What changed most across the tracked charts?
**Verdict:** Replace the single mixed-basis ranking. Sorting by absolute change favors already-large games; sorting by percent change favors tiny baselines. Entrants currently receive a pseudo-delta equal to their full player count, which is not comparable to a continuing game’s observed change.

**Alternatives**

1. **Baseline-size vs. percent-change scatter.** Log baseline size and percent change show small-base noise separately from meaningful challengers. Label a few important games directly and retain a sortable table for exact values; dense regions need filtering.
2. **Per-category mover strips.** Four same-basis lists or diverging bars, each comparing within its category. Easy to scan and honest about category-specific baselines, but uses more vertical space and may repeat cross-category games.
3. **Persistent-mover board.** Shows direction across the last several observed snapshots and identifies sustained movement. It filters one-snapshot noise but is not a substitute for one-off large changes and needs a clear observation-count basis.

**Recommendation:** A sortable, dense mover view should include baseline players, current players, absolute delta, percent change when baseline is nonzero, category, and comparison timestamp. Give entrants and exits their own rows/sections with first/last observed dates. Add a persistence measure only when its sample window and count are visible. Never include entrants in continuing-game growth rankings.

### 3.3 Overview overlap statement

**Question:** How many distinct games appear in multiple charts?
**Verdict:** Useful context, but currently a sentence rather than an actionable comparison. Because category timestamps may differ, label it “overlap across latest available category snapshots,” with per-category timestamps or a synchronized-snapshot note. Do not call it synchronized market overlap.

**Alternative presentations:** (1) retain a count with a drill-down to the membership matrix; (2) show a compact overlap table by category pair; (3) show a game presence strip on detail pages. The matrix is not the overview’s primary landing view.

### 3.4 Category snapshot summary and movement lists

`SnapshotSummary` is a summary band, not a chart. Keep it, but show churn as a rate alongside counts, distinguish entered/exited/continuing games, and link each tile to its corresponding section. If player deltas are summarized, show both count of games and sum of player change.

`ChartMovement` entered/exited lists are among the clearer existing surfaces and should remain. Make their basis explicit (“since previous observed snapshot in this chart”). Where the data supports it, link a new category entrant to its other observed chart appearances; do not call it a new Roblox game.

### 3.5 Genre player trend (`GenreTrendChart`, category and global)

**Question:** How have genre player totals changed over the selected window?
**Verdict:** A time-based comparison is appropriate, but top-6 plus “Other” hides the long tail and lets the largest genre flatten the rest. “Other” is not an actionable genre. Color assignment can change as top-6 membership changes, making identity unreliable across routes and ranges.

**Alternatives**

1. **Small multiples for all genres.** Shows each trajectory without line overlap; shared scales support comparison but may make smaller genres nearly flat. Use a compact grid with a clear shared/per-panel scale choice.
2. **Indexed lines (100 at the window start).** Compares relative rise/fall without Simulation dominating the axis. It hides absolute size and requires baseline/sample disclosure.
3. **Start-to-end slopegraph or rank-bump chart.** Quickly shows which genres moved or overtook others, but loses the path between endpoints and can tangle with many series.
4. **Genre-by-time heatmap.** Shows all genres and scrape passes compactly, with exact values on focus. It trades fine trend shape for dense categorical comparison and needs a visible color scale.

**Recommendation:** Prefer an all-genre heatmap plus a sortable table for dense research, with a clearly labeled absolute/share toggle or focused selected-genre trend. Keep stable identity colors for selections and direct labels; do not make color or hover the only way to identify a genre.

### 3.6 Full category table

**Question:** What are the exact values and order for every game in this chart snapshot?
**Verdict:** Keep the table; it is the right primary representation for roughly 100 named rows. Add sorting, a visible sort state, search/filter, tabular numerals, and subtle in-cell player bars. State that position is derived from player-count ordering, not Roblox’s official rank.

**Alternatives**

1. **Sortable table with in-cell bars.** Preserves exact names and numbers while showing scale; best default for research.
2. **Rank-volume profile with selectable points.** Shows the head/tail distribution and can reveal large gaps, but hides names until selection and cannot replace the table.
3. **Dot plot/ranked bar list with a linked details table.** Improves magnitude scanning but uses more space and is less efficient for precise sorting across many columns.

**Recommendation:** Keep the table as the durable, accessible detail surface; add a compact visual scale rather than replacing it.

### 3.7 Genres page endpoint trio (line, stacked area, bar)

**Question:** How are genres distributed and changing?
**Verdict:** The line and stacked area are different encodings of the same `getGenreTrend` data; the bar and ranking table repeat current ordering. The stacked area’s mid-bands are hard to read, and the three equal-weight cards do not tell users which view to trust.

**Alternatives**

1. **Single line view with isolate-on-click and absolute/share toggle.** Combines trend and composition questions without three separate cards; requires a visible “show all” control.
2. **Genre-by-time heatmap.** Shows all genres and time points compactly; less precise for path shape, but strong for finding outliers and long-tail movement.
3. **Rank-bump chart.** Answers “who overtook whom?” and is insensitive to magnitude skew, but omits magnitude.
4. **Current ranked bar plus one trend view.** “Now + change” preserves a strong snapshot anchor and removes duplicate charts.

**Recommendation:** Retain one current-state ranked bar/table and one all-genre trend view. Remove the raw stacked area unless it becomes a clearly normalized share view. `/genres` must expose all five mandated ranges: 3 hours, daily, 3 days, weekly, monthly.

### 3.8 Genre-combination trend (`genre_l1`/`genre_l2`)

**Question:** Which genre/subgenre combinations are moving?
**Verdict:** A top-6 line chart is premature when L2 coverage is partial and combinations are long-tailed. Its “Other” series and changing palette obscure identity.

**Alternatives**

1. **Table-first with sparkline and delta columns.** Exact names and counts fit long combination labels; does not show cross-series shape as strongly.
2. **Slopegraph for a small top-N.** Makes endpoint movement legible, but retains subset bias and becomes tangled past a modest number of combinations.
3. **Treemap of current size with growth coloring.** Shows composition, but area comparisons are approximate and the smallest combinations—the ones a user may be seeking—nearly disappear.

**Recommendation:** Demote this view until coverage is clearly disclosed. Prefer a searchable table with sample counts and compact sparklines; do not present partial L2 data as a complete genre market.

### 3.9 Genre ranking tables (genre and combination)

**Question:** How are genres ranked now, and which moved in the weekly comparison?
**Verdict:** Tables and newcomer/departure lists are useful. Direction-only rank movement hides the player-count change behind a rank shift; category-local baselines are not a synchronized seven-day comparison.

**Alternatives**

1. **Sortable table with rank, player delta, and sparkline.** Keeps exact values and history together; wider than a compact rank list.
2. **Rank-bump chart.** Best for rank-order changes; hides player magnitude.
3. **Paired dot/dumbbell rows for baseline and current players, with rank change.** Shows both magnitude and movement but needs disclosed per-category or shared-snapshot baselines.

**Recommendation:** Keep tables; show actual baseline/current timestamps and sample counts. Align to a shared-snapshot comparison before claiming cross-category weekly rank movement, or label it explicitly as category-local “closest snapshot at least seven days earlier.”

### 3.10 Genre concentration (`GenreConcentrationChart`)

**Question:** Is a genre’s tracked player distribution concentrated in a few games?
**Verdict:** HHI is a valid derived tracked-sample measure, and a time series is appropriate for one selected genre. A dropdown alone makes genre-to-genre comparison difficult, and HHI is not an intuitive user-facing label.

**Alternatives**

1. **Small-multiple HHI trend board.** Compares every genre over time; needs a shared readable scale and sample-size labels.
2. **Current concentration board.** One sortable row per genre, showing top-game and top-three player shares, with an optional HHI value and trend sparkline. Directly understandable, but loses full path unless selected.
3. **Top-game share composition over time.** Shows how top games account for a genre’s players; explains why concentration changed but is a focused drill-down.
4. **Concentration-vs-size scatter.** Compares tracked HHI with tracked player totals; concise, but abstracts the cause.

**Recommendation:** Lead with plain-language tracked-sample shares (“top game share,” “top three share”) and denominator/game count. Keep HHI as a secondary, defined statistic if useful. Do not import generic concentration thresholds as if they were Roblox-market truth.

### 3.11 Genre opportunity matrix

**Question:** Which tracked genres combine player demand with relatively few tracked games?
**Verdict:** This is the most valuable analytical concept, but the current plot is difficult to interpret: genre names are hover-only, the linear game-count axis compresses small genres, growth magnitude is reduced to three colors, and four encodings compete without explaining what counts as “opportunity.”

**Alternatives**

1. **Direct-labeled quadrant scatter.** Put game count on a disclosed log axis and tracked players on a readable scale; label each genre, show growth magnitude and paired count, and name the quadrants in plain language. Boundaries are editorial and must be explained.
2. **Aligned per-genre dot plot.** One row per genre with players, game count, median or growth values on aligned scales. More precise and accessible, but loses the 2-D quadrant gestalt.
3. **Treemap.** Area for player totals and color for growth; intuitive for composition but hides small genres and makes area comparisons imprecise. Do not choose as the primary opportunity view.
4. **Start/end map or trails.** Shows genres becoming more/less crowded through the selected period, but can clutter and should follow a trustworthy static view.

**Recommendation:** Repair rather than remove the matrix. Use direct labels, logarithmic scaling where values span orders of magnitude, clearly labeled axes/quadrants, continuous growth values, and visible game count/paired sample. Pair with a sortable table. Name it “tracked-chart genre demand and competition,” not a commercial prediction.

### 3.12 Game growth (`GameGrowthChart`)

**Question:** Which games grew or declined most in the interval?
**Verdict:** Signed bars are defensible, but ranking only by raw percentage makes tiny baselines dominate; ranking only by absolute change favors already-large games. The category and baseline are difficult to compare in the current split panels.

**Alternatives**

1. **Baseline-size vs. percent-change scatter.** Shows meaningful growth and small-base noise together; needs direct labels for a limited set and a table for all rows.
2. **First-to-last dumbbell.** Shows actual baseline and endpoint alongside direction; percentage needs a label and long lists take space.
3. **Dual-metric sortable table or dot view with a minimum-baseline filter.** Smallest implementation path and exact values; filters must not conceal how selected thresholds affect the result.
4. **Paired absolute and percent rankings.** Makes two valid rankings explicit, but repeats views and is less useful than one joint encoding for finding challengers.

**Recommendation:** Use one joint view plus a sortable table with baseline, current, absolute change, percent change, and persistence. Separate entrants/exits. Show the observed interval and sample; do not treat absent baseline as zero.

### 3.13 Genre growth vs. tracked market (`GenreGrowthChart`)

**Question:** Which genres’ matched games grew faster or slower than the tracked cohort?
**Verdict:** Matched-cohort methodology is useful and the diverging percentage-point bar is reasonable, but the chart does not put its market-growth reference in the geometry. Small and large paired samples look equally reliable.

**Alternatives**

1. **Paired dot plot.** Show each genre’s growth beside the tracked cohort’s growth on the same row; the connecting distance is the percentage-point gap. Clear, but taller.
2. **Diverging relative-growth bars with a labeled market reference.** Retains the compact current shape; sample-size caveats remain important.
3. **Growth-vs-baseline-size quadrant.** Shows relative performance and baseline scale, with paired-game count as reliability context; more analytical, less immediate.

**Recommendation:** Prefer paired dots or bars explicitly centered on the tracked-cohort benchmark. Put paired game count, endpoints, and absolute player totals next to the chart; avoid repeating the same figures in tiles and a nine-column table.

### 3.14 Game detail header

**Question:** What is this game and how is it performing?
**Verdict:** The 12-stat header is appropriately dense for a research page, but mixes identity, performance, and provenance with equal emphasis; current players lacks an immediate change cue.

**Alternatives**

1. **Three labeled bands: identity, performance, provenance.** Keeps all stats while giving the reader a scanning order.
2. **Compact performance strip plus identity sidebar.** Makes players, delta, peak, and votes easy to compare; can crowd smaller screens.
3. **Header with small trend cue and expandable secondary facts.** Keeps the initial view focused while preserving details; secondary data becomes less visible.

**Recommendation:** Use grouped bands, add a delta with its actual comparison interval to current players, and preserve the full stat set in responsive layout.

### 3.15 Game player history (`GameHistoryChart`)

**Question:** How has this game’s player count changed over the chosen window?
**Verdict:** A line is right and the table twin is valuable. The view omits category entry/exit events, peak context, and comparison to relevant peers. A single deduplicated player series is more honest than redundant category lines when counts are identical at a timestamp.

**Alternatives**

1. **Annotated timeline.** Add chart-entry/exit markers and peak/last labels; event overlap needs a compact legend.
2. **Line with a quiet delta-bar band.** Makes snapshot-to-snapshot movement explicit; adds vertical space and must not overpower the line.
3. **Per-category small multiples.** Useful only when category histories/timestamps or membership differ; otherwise repeated lines add no information.
4. **Indexed game-vs-genre cohort overlay.** Answers “is it outperforming peers?” but needs clear cohort and baseline disclosure.

**Recommendation:** Keep the line, add a chart-presence strip and entry/exit annotations, and offer an indexed peer comparison as an optional view. Do not duplicate identical category series.

### 3.16 Game genre landscape (`GenreChart`)

**Question:** How does this game’s genre compare with other genres by tracked players and like ratio?
**Verdict:** Separate measures are preferable to a misleading dual axis, but the two ranked charts use different orderings, so rows do not actually align. Like ratios without vote/game counts invite false confidence.

**Alternatives**

1. **Shared-rank paired dot plot.** One genre row order, with player and like-ratio dots. Compact and comparable, though less visually emphatic than bars.
2. **Players-vs-like-ratio scatter.** Reveals high-player/low-ratio positioning; needs sample-size cues and clear axes.
3. **Aligned bar rows with delta column.** Keeps exact values and adds momentum; can become overly wide with multiple measures.

**Recommendation:** Keep one shared genre row order and show sample counts for ratios, with a compact movement measure. Maintain the game’s genre highlight without relying on color alone.

### 3.17 Global genre trend on game detail

This reuses the same `GenreTrendChart` as the category page, so the alternatives and critique in 3.5 apply. The selected range is shared with the individual game history chart, coupling two unrelated analytical questions.

**Recommendation:** Give game history and global genre trend independent range controls. Keep the five required ranges available on both.

## 4. Dashboard-wide assessment

### Redundancy and page organization

- `/genres` presents a line, stacked area, and bar from the same trend read, then repeats rankings in tables. The current stacked area is not a normalized share chart, and its middle bands are difficult to read.
- Genre ranking bars/tables duplicate current ordering. Retain the table and one clearly distinct current/trend visualization.
- `/growth` and `/opportunities` both compare genre growth with a tracked-market baseline, but endpoint/cohort rules differ. Align the definitions or explicitly state why they answer different questions.
- Opportunity methodology prose is repeated; keep one concise, visible explanation beside the axes.
- Category pages stack summary, movement lists, trend, and full table. Add section hierarchy/anchors so users can reach the data they came for without removing content.
- Chart-category routes should be easier to reach than a hidden dropdown; the research routes should be grouped but not buried.

### Missing analytical perspectives

- Head/tail distribution and explicit per-category player-count spread.
- A joint absolute/relative view for rising challengers, with entrants separate.
- Visible full-genre trend (not only the largest six) and stable identity across ranges.
- The actual paired sample and time basis behind genre-vs-cohort growth.
- An explanation of what is observed versus inferred: category presence, overlap, genre composition, and sampled coverage.
- Game chart-presence history and event context; current product questions include behavior across categories, not only one player line.
- Search/filter/sort paths that let users move from a chart scan into a competitor or genre investigation.

### Missing functionality and interaction issues

- `/genres` must include all five mandated history windows. Use one consistent range control, place it above the content it controls, and show active state; `/growth` currently has a dynamic Tailwind border class that does not compile.
- Standardize range labels (“3 hours,” “Daily,” “3 days,” “Weekly,” “Monthly”) and actual endpoint timestamps.
- Give unrelated charts independent ranges. Preserve range and filter state in the URL where practical so a research view can be shared or refreshed.
- Add sortable tables, direct chart labels, chart/table selection linkage, and keyboard/touch alternatives to hover.
- Make category, genre, maturity, and tracked-sample filters available where they answer a real question; do not add filters only to increase apparent sophistication.
- Keep error/loading states localized so one query failure does not unnecessarily blank unrelated views.
- Treat mobile as a compact research surface, not a pared-down marketing page: keep exact numbers, labels, and key comparisons available.

## 5. Prioritized redesign proposal

### Visual design problems

Apply Impeccable's product-first principles: make hierarchy, typography, and interaction feedback serve real research tasks; use color as a consistent data cue rather than decoration; avoid generic SaaS hero sections and oversized cards. This does not mean stripping information—the goal is to make the dense content scannable and intentional.

1. **Hierarchy is too uniform.** Separate scope/time/provenance, headline values, comparisons, and secondary identity details using type, spacing, table alignment, and restrained color—not oversized cards.
2. **Magnitude is mostly encoded as text.** Use subtle bars or dots alongside exact numerals; label any log scale and retain linear access where useful.
3. **Genre identity is unstable.** `tokens.ts` promises identity-based genre hues, but some chart assignments use rank or a changing subset. Create one stable global genre-to-color mapping and always include labels/secondary cues.
4. **Some interaction states are invisible or inconsistent.** Fix the growth range active-state style; standardize range controls and selection feedback.
5. **Overuse of equal-weight cards obscures the research sequence.** Keep density, but use strong section headings, concise context lines, aligned tables, and a clear primary visualization.

### Information architecture problems

1. Use **Overview / Charts / Research** as the primary navigation groups; place Genres, Growth, and Opportunities under Research while retaining their URLs.
2. Keep the Overview for “what changed in the latest observed charts?”; category pages for full chart detail; game pages for competitor history; Research for genre and growth comparisons.
3. Keep the four chart categories directly discoverable. Keep game detail reachable from global search and table rows rather than competing as a research section.
4. Describe Opportunities as tracked-chart demand/competition, not as forecasted commercial opportunity.
5. Preserve all working routes and workflows; reorganize rather than rebuild.

### Data visualization problems

1. Make a ranked list’s player scale visible without sacrificing exact values.
2. Replace mixed-basis mover sorting with explicit absolute and percent change, baseline size, category, interval, and a separate entrant/exit treatment.
3. Make all 15 genres inspectable. Prefer one decisive all-genre trend view plus a sortable table; offer absolute/share as a labeled mode rather than redundant stacked charts.
4. Repair the opportunity matrix with direct labels, scale suitable for skew, visible game and paired counts, continuous growth context, and disclosed quadrant boundaries.
5. Make growth comparisons show the tracked cohort as an explicit reference, and show matched sample count and endpoints.
6. Present concentration in plain language (top-game/top-three share) and denominator first; HHI may remain as a secondary explained statistic.
7. Retain table twins as exact, accessible fallbacks. Add sorting and connect chart selections to matching rows.

### Missing functionality

1. Shared vocabulary for snapshot times, comparison windows, and tracked-sample scope.
2. Sort/search/filter and cross-view navigation for the research tasks above.
3. Game chart-presence strip and observed entry/exit events.
4. Optional persistence indicator for continuing-game growth, with the number of observed snapshots stated.
5. Coverage indicators for partial passes, categories present, paired games, and enrichment coverage wherever those affect a comparison.
6. URL-persisted range/selection state and keyboard/touch access to chart data.

## 6. Debate and judge’s ruling

### Optimist — product and IA

**Case for the findings:** The dashboard already contains enough player, vote, genre, category, and history data to produce useful comparisons. Clearer head/tail context, sustained movement, labeled opportunity views, stable color identity, and grouped research navigation can create meaningful value without a backend rebuild. Keep tables and density.

**Risks acknowledged:** More comparisons can create clutter, false precision, and small-baseline noise. Category snapshots may differ in time; percentage changes can overstate small counts.

### Pessimist — data integrity and risk

**Case against overreach:** A “right now” headline, generic “market growth,” cross-category overlap, weekly genre ranks, HHI, or entries/exits can mislead if snapshot times, sample scope, and membership rules are hidden. More panels and repeated queries can make semantics drift across pages. Avoid commercial scores, causal language, full-market claims, and unsupported enrichment assumptions.

**Guardrails:** Use category timestamps, matched cohorts, paired counts, tracked-sample denominators, and observed-snapshot language. Defer advanced cross-category comparisons until their baselines are consistent.

### Roblox developer — user of the website

**Case for the findings:** Exact counts, readable names, visible baseline and percent change, direct genre labels, stable identity colors, a sortable table, and a labeled opportunity view help answer practical research questions. Entrants are not growth; the two must never share a delta ranking.

**What to avoid:** A matrix as the landing page, hover-only identity, a three-chart genre stack, an HHI-first label, treemaps as decision tools, repeated mini-charts with identical values, or a minimalist page that hides details. Preferred pattern: one decisive view plus its table twin.

### Judge’s decision

The positions converge on trust, direct labels, exact values, and preserving dense research utility. The tension is how many analytical views to add. The decision is **dense, not indiscriminate**:

- Keep all core counts and tables; reduce duplicated encodings, not information.
- Prefer one primary chart and one exact sortable table per question; let filters, tabs, or drill-downs reveal secondary comparisons.
- Treat opportunities as descriptive comparison within the tracked sample, never as prediction.
- Use absolute change and relative change together for continuing games; keep entries/exits separate.
- Make snapshot and cohort semantics visible before adding more advanced views.
- Do not use HHI as the primary user-facing concept; show top-game/top-three share and denominator, with HHI secondary if retained.
- Do not use a membership matrix as the Overview’s default; surface it as a game/overlap drill-down.
- Do not use generic legal concentration thresholds as Roblox-market truth.

## 7. Recommended next steps

The proposal is for discussion and sequencing only. No UI, backend, schema, policy, or scraper work should begin until the user approves the direction.

### Phase 0 — Agree on definitions and the first screen

- Confirm the product vocabulary: “latest observed snapshot,” “previous observed category snapshot,” “tracked-chart sample,” “matched games,” “entered/absent,” and “player-count order.”
- Select one primary flow for the redesign review: scan charts → identify a challenger → inspect genre/competition → inspect the game’s history.
- Decide which summary comparisons belong on Overview versus Research. Keep the four chart lists as the first-screen anchor.

### Phase 1 — Trust and interaction foundation

- Standardize category-specific freshness, endpoint labels, range terminology, and sample counts.
- Ensure all chart range controls expose 3 hours, daily, 3 days, weekly, and monthly; fix the invisible selected state on Growth.
- Make stable genre colors a single identity mapping and add text labels so color is never the only identifier.
- Separate entrants/exits from matched player growth and disclose baseline, current count, and comparison time.
- Review the latent snapshot row-count issue before using row counts in UI; audit category-local versus shared baselines before presenting cross-category weekly comparisons.

### Phase 2 — Decision-grade primary views

- Keep the four overview ranked panels; add restrained player-scale cues and improve cross-category navigation.
- Replace the single movers ranking with one joint absolute/relative view and a sortable exact-value table; keep entrants/exits as separate events.
- Replace the Genres page’s redundant line/area/bar stack with one all-genre trend view and its table twin.
- Repair the opportunity matrix with direct labels, disclosed scales, sample counts, readable growth magnitude, and explicit tracked-sample wording.
- Refine game and genre growth to show baseline/current values, the tracked-cohort reference, and paired counts.

### Phase 3 — Connected research

- Add game chart-presence history and observed entry/exit markers; avoid duplicating identical category player lines.
- Add optional game-vs-genre comparison on a clearly disclosed matched/indexed basis.
- Make range and selection state shareable where appropriate, and connect chart focus to table rows.
- Add persistence for movers only after the observation window and missing-snapshot behavior are defined.

### Phase 4 — Validate before expanding

- Test representative user tasks: scan a category, find a rising challenger, compare two genres, assess tracked competition, and inspect a game’s chart history.
- Test large/small baselines, newly entered games, games in multiple categories, missing/uneven snapshots, partial genre enrichment, and small paired samples.
- Verify desktop and mobile density, keyboard/touch access, chart labels, table sorting, error states, query volume, and data consistency.
- Revisit lower-priority views only after the primary tasks work; do not add speculative analytics to fill empty space.

### Acceptance criteria for a future implementation

- Every research visualization names its data scope, time basis, metric, and sample/paired count where relevant.
- No chart calls player-count order an official Roblox rank, `Top Earning` revenue, tracked charts the whole market, or entry a measured zero-to-current gain.
- Continuing-game growth shows both absolute and relative change when mathematically defined; entrants and exits are separated.
- Every genre keeps the same identity across routes and ranges, and all critical chart identities are available without hover.
- All five required history ranges are available on relevant charts with a visible active state and range label.
- Tables remain available, sortable, readable, and connected to their chart selections.
- Existing routes and working functionality are preserved; no database or scraper changes are required for the recommended first phases.

## 8. Sources reviewed

- `PRODUCT.md` — purpose, user workflows, product decisions, measured data baseline, and unsupported metrics.
- `AGENTS.md` — architecture, database constraints, security, and five-range chart requirement.
- `frontend/app/page.tsx`, `frontend/app/charts/[category]/page.tsx`, `frontend/app/genres/page.tsx`, `frontend/app/opportunities/page.tsx`, `frontend/app/growth/page.tsx`, `frontend/app/games/[universe_id]/page.tsx`.
- `frontend/components/` — chart, table, range, category, and game components listed above.
- `frontend/lib/queries.ts`, `frontend/lib/types.ts`, and `frontend/lib/tokens.ts` — query, snapshot, metric, range, and color semantics.
