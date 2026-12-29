# Project Architecture and Security

## Technology Stack

- **Next.js** — React framework for the application
- **React** — UI library
- **TypeScript** — Presentation-oriented transformations and formatting
- **Tailwind CSS** — Styling
- **Supabase** — Primary backend infrastructure (PostgreSQL and Supabase JS)

## General Architecture

- Use a Next.js application with Supabase as the primary backend infrastructure
- The browser communicates directly with Supabase for authorized data access
- PostgreSQL is responsible for data filtering, aggregation, and analytical queries
- TypeScript is responsible for presentation-oriented transformations and formatting
- **Do not introduce a separate Express backend unless explicitly discussed and approved**

## Separation of Responsibilities

- **React components:** UI and user interactions
- **Supabase client:** Database communication
- **PostgreSQL:** Data retrieval and analytics
- **Next.js server functionality:** Only when a concrete requirement justifies it

**Avoid unnecessary architectural abstractions and design patterns.**

## Existing Database (Supabase project)

### `game_stats` Table

- **Primary key:** `(universe_id, chart_category, scraped_at)`
- Columns:
  - `universe_id BIGINT` — stable game identity
  - `chart_category TEXT` — one of: top-trending, up-and-coming, top-playing-now, top-earning
  - `game_name TEXT` — display label (names can change or collide)
  - `current_player_count INTEGER` — snapshot player count
  - `total_upvotes INTEGER` — total upvotes
  - `total_downvotes INTEGER` — total downvotes
  - `content_maturity TEXT` — maturity rating
  - `genre_l1 TEXT` — primary genre label (15 values)
  - `scraped_at TIMESTAMPTZ` — observation timestamp

**Constraints:**
- A game may appear in more than one chart category — never assume single-category membership
- Account for the existing composite primary key when designing queries

### `scrape_runs` Table

- **Columns:**
  - `id UUID`
  - `category TEXT`
  - `scraped_at TIMESTAMPTZ`
  - `data JSONB` — raw scraper responses

**Security:** Must not be accessible to anonymous or authenticated browser clients. RLS is enabled. No public access policies should be introduced. Preserve the existing trusted ingestion pipeline.

## Security Model

### `game_stats` — Public Read Access

- **Anonymous visitors may read records.**
- **Anonymous visitors must not be able to insert, update, or delete records.**
- RLS is enabled
- An existing public SELECT policy allows anonymous reads: `Public can read game stats` (SELECT, anon)

### `scrape_runs` — No Browser Access

- **Must not be accessible to anonymous or authenticated browser clients.**
- RLS is enabled
- **No public access policies should be introduced**
- Preserve the existing trusted ingestion pipeline

### Credentials

- Use the **Supabase publishable key** for browser-side access
- **Never expose the service-role key or other privileged credentials** in client-side code
- **Never commit secrets or populated environment files**
- Use environment variables for configuration only

## Git and Pull Request Workflow

- Never implement feature work directly on `main`
- Create a descriptive feature or fix branch
- Keep changes scoped to the assigned task
- Run relevant tests before pushing
- Push completed work to the remote repository
- Open a GitHub Pull Request targeting `main`
- Include a summary of changes
- Include tests executed and their results
- Mention known issues and incomplete work
- **Never merge your own pull requests**
- **Never force-push or rewrite shared branch history without explicit approval**

Do not claim a PR was created unless GitHub confirms it.

## Coding Practices

- Use TypeScript
- Prefer clear, readable, maintainable implementations
- Avoid unnecessary classes, interfaces, abstractions, and design patterns
- **Do not introduce abstractions merely for the sake of architectural consistency**
- Prefer small, cohesive components and functions
- Keep database queries and presentation concerns appropriately separated
- Handle loading, empty, and error states
- **Avoid unnecessary data fetching and repeated database queries**

Do not rewrite existing implementations when a smaller modification is sufficient.

## Agent Working Guidelines

- Inspect the existing project structure before making changes
- Understand existing implementations before modifying them
- Explain proposed architectural decisions and their tradeoffs
- Work incrementally, completing one logical task at a time
- **Do not implement unrelated features without approval**
- **Do not silently introduce new dependencies**
- **Do not modify database schemas or security policies without approval**
- **Do not overwrite working implementations with speculative replacements**
- Report modified files, important implementation decisions, and verification results after completing a task

When uncertain about an architectural decision, explain the alternatives and ask before committing to a direction.

## Development Workflow

Before considering a task complete:

- Run relevant lint checks
- Run relevant tests when available
- Run a production build when appropriate
- Report any failures and unresolved issues

Do not claim that something works unless it has been verified.

## Data Chart Timespans

When creating a new chart/graph, each graph should contain a toggle for the span of the historical data to be seen, specifically the following:
- 3 hours
- Daily
- 3 days
- Weekly
- Monthly

## Repository Structure

```
/ (root)
  AGENTS.md          — Architecture, DB schema, security, agent guidelines
  PRODUCT.md         — Product purpose and dashboard behavior spec
  docs/
    archive/         — Original unmodified documents
      DASHBOARD_REDESIGN_CRITIQUE_AND_STRATEGY.md — Approved frontend visualization spec
    planning/        — Consolidated planning and tracking documents
      PRODUCT_PURPOSE.md — Vision, mission, product purpose
      DASHBOARD_GOALS.md — Dashboard specs, checklist, acceptance criteria
      ARCHITECTURE_SECURITY.md — Full architecture/security + agent working guidelines
      progress_check.md  — Completed and verified work, known issues
      to_do.md           — Prioritized next actions
  backend/           — Scraper project (separate from dashboard)
  docs/              — Git workflow and other docs
  frontend/          — Next.js/React/TS codebase
```

## Existing Frontend Routes (Preserved)

- `/` — Overview (four category panels)
- `/charts/[category]` — Category detail
- `/genres` — Genre research
- `/opportunities` — Genre opportunity matrix
- `/growth` — Game/genre growth
- `/games/[universe_id]` — Game detail page

All working routes and functionality are preserved; no database or scraper changes are required for the recommended frontend phases.