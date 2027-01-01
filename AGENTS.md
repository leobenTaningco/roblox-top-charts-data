# AGENTS.md

## 1. Project Overview

Roblox Analytics is a public-facing historical analytics dashboard built around Roblox chart data.

The application visualizes historical game statistics collected by an existing Roblox scraper.

Its primary purpose is to make historical Roblox chart data accessible through interactive dashboards, tables, filters, and analytical visualizations.

This is a separate application from the existing scraper. The scraper is responsible for collecting data; this application is responsible for presenting and analyzing it.

## 2. Technology Stack

- Next.js
- React
- TypeScript
- Tailwind CSS
- Supabase (PostgreSQL and Supabase JS)

Additional dependencies should only be introduced when they serve a concrete requirement.

Before introducing a dependency:
- Explain what problem it solves.
- Explain why existing dependencies or native functionality are insufficient.
- Explain its impact on the project.

Do not introduce dependencies without justification.

## 3. Architecture

### 3.1 General Architecture

- Use Next.js with Supabase as the primary backend infrastructure.
- The browser communicates directly with Supabase for authorized data access.
- PostgreSQL is responsible for data retrieval, filtering, aggregation, and analytical queries.
- TypeScript is responsible for presentation-oriented transformations, formatting, and UI-specific calculations.
- Do not introduce a separate Express backend unless explicitly discussed and approved.

### 3.2 Separation of Responsibilities

- **React components:** UI rendering and user interactions.
- **Supabase client:** Database communication and query execution.
- **PostgreSQL:** Data retrieval, filtering, aggregation, and analytical operations.
- **Next.js server functionality:** Used only when a concrete requirement justifies server-side execution.

Keep responsibilities clear without introducing unnecessary architectural abstractions or design patterns.

Do not create abstractions solely for the sake of abstraction.

### 3.3 Data and Query Design

- Avoid duplicating database queries and analytical logic.
- Keep database access separate from presentation logic.
- Prefer reusable query functions when multiple consumers share the same data requirements.
- Avoid unnecessarily large modules with unrelated responsibilities.
- Preserve existing behavior when refactoring unless a behavior change is explicitly approved.

## 4. Existing Database

The Supabase project already contains the following tables.

### 4.1 game_stats

| Column | Type |
|---|---|
| universe_id | BIGINT |
| chart_category | TEXT |
| game_name | TEXT |
| current_player_count | INTEGER |
| total_upvotes | INTEGER |
| total_downvotes | INTEGER |
| content_maturity | TEXT |
| genre_l1 | TEXT |
| scraped_at | TIMESTAMPTZ |

Primary key:

`(universe_id, chart_category, scraped_at)`

### 4.2 scrape_runs

| Column | Type |
|---|---|
| id | UUID |
| category | TEXT |
| scraped_at | TIMESTAMPTZ |
| data | JSONB |

This table stores raw scraper responses.

### 4.3 Database Constraints

- Do not modify existing tables, columns, primary keys, triggers, or database functions without explicit approval.
- Do not create additional database objects without explaining their purpose and obtaining approval.
- Do not assume a game appears in only one chart category.
- Account for the existing composite primary key when designing queries.
- Do not assume that `universe_id` alone uniquely identifies a historical game-stat record.
- Preserve the existing database schema unless changes are explicitly approved.

## 5. Security

The dashboard is publicly readable, but public access must remain restricted to explicitly authorized data.

### 5.1 game_stats

- Anonymous visitors may read records.
- Anonymous visitors must not be able to insert, update, or delete records.
- RLS is enabled.
- An existing public SELECT policy allows anonymous reads.

Preserve these permissions.

### 5.2 scrape_runs

- Must not be accessible to anonymous or authenticated browser clients.
- RLS is enabled.
- No public access policies should be introduced.
- Preserve the existing trusted ingestion pipeline.

### 5.3 Credentials

- Use the Supabase publishable key for browser-side access.
- Never expose the service-role key or other privileged credentials in client-side code.
- Never commit secrets or populated environment files.
- Use environment variables for configuration.
- Do not weaken existing security policies to simplify application functionality.

## 6. Historical Chart Timespans

Every newly created historical chart or graph must provide a timespan selector.

The selector must support the following options:

| Option | Intended Data Range |
|---|---|
| 3 hours | Last 3 hours |
| Daily | Daily view |
| 3 days | Last 3 days |
| Weekly | Weekly view |
| Monthly | Monthly view |

### 6.1 Behavior

- Each chart must allow users to switch between the supported timespans.
- Changing the selected timespan must update the displayed historical data.
- Timespan filtering should be performed at the database/query level whenever practical, rather than fetching unnecessary historical records and filtering everything in the browser.
- Ensure the selected timespan is reflected accurately in the chart's displayed data.
- Do not silently substitute one timespan for another.
- Handle insufficient historical data gracefully.

### 6.2 Existing Charts

When modifying an existing chart, preserve its current behavior unless the task explicitly requires changes.

Do not unnecessarily introduce different timespan implementations across charts. Reuse shared functionality where appropriate.

## 7. Engineering Practices

### 7.1 General Development

- Understand existing implementations before modifying them.
- Prefer incremental changes over unnecessary rewrites.
- Preserve existing functionality unless a change is explicitly required.
- Avoid unrelated modifications.
- Do not introduce speculative features or infrastructure.
- Explain meaningful architectural changes and their tradeoffs.

### 7.2 Validation

Run appropriate validation when implementation is complete or when a meaningful milestone warrants it.

Do not repeatedly run builds, linting, and the entire test suite after every small edit unless necessary to diagnose a specific issue.

Validation should be proportional to the scope and risk of the changes.

### 7.3 Approval Boundaries

Obtain explicit approval before:
- Modifying the existing database schema.
- Changing RLS policies or security boundaries.
- Introducing a separate backend service.
- Adding dependencies with significant architectural implications.
- Performing broad rewrites outside the approved scope.

## 8. Project Documentation and Architectural References

Before investigating unfamiliar modules or performing architectural refactoring, follow this documentation order:

1. Read `docs/ARCHITECTURE-CHANGELOG.md` for recent changes, architectural decisions, and potentially outdated references.
2. Consult `docs/ARCHITECTURE.md` for the broader technical architecture and existing implementation documentation.
3. Consult the Understand Anything knowledge graph when additional dependency, relationship, or code-navigation context is needed.
4. Verify findings against the actual source code before modifying anything.

### Documentation Responsibilities

- `AGENTS.md`: Authoritative engineering instructions and project constraints.
- `docs/ARCHITECTURE.md`: Maintained technical documentation of the actual system.
- `docs/ARCHITECTURE-CHANGELOG.md`: Historical record of meaningful architectural changes and documentation synchronization.
- Understand Anything: Generated architectural navigation and dependency reference.
- Source code: Authoritative implementation.

When completing meaningful architectural changes:

- Update the relevant technical documentation.
- Add an entry to `docs/ARCHITECTURE-CHANGELOG.md`.
- Determine whether Understand Anything needs regeneration.
- Record whether regeneration was completed or deferred.

Do not regenerate Understand Anything unnecessarily, and do not treat its generated graph as authoritative when it conflicts with verified source code.