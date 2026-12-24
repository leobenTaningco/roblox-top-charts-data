# AGENTS.md

## 1. Project Overview

Roblox Analytics is a public-facing historical analytics dashboard built around Roblox chart data.

The application visualizes historical game statistics collected by an existing Roblox scraper.

Its primary purpose is to make historical Roblox chart data accessible through interactive dashboards, tables, filters, and analytics.

This is a separate application from the existing scraper.

## 2. Technology Stack

- Next.js
- React
- TypeScript
- Tailwind CSS
- Supabase (PostgreSQL and Supabase JS)

Additional dependencies should only be introduced when they serve a concrete requirement.

Explain the purpose of new dependencies before introducing them.

## 3. Architecture

### General Architecture

- Use a Next.js application with Supabase as the primary backend infrastructure.
- The browser communicates directly with Supabase for authorized data access.
- PostgreSQL is responsible for data filtering, aggregation, and analytical queries.
- TypeScript is responsible for presentation-oriented transformations and formatting.
- Do not introduce a separate Express backend unless explicitly discussed and approved.

### Separation of Responsibilities

- React components: UI and user interactions.
- Supabase client: Database communication.
- PostgreSQL: Data retrieval and analytics.
- Next.js server functionality: Only when a concrete requirement justifies it.

Avoid unnecessary architectural abstractions and design patterns.

## 4. Existing Database

The Supabase project already contains the following tables.

### game_stats

- universe_id BIGINT
- chart_category TEXT
- game_name TEXT
- current_player_count INTEGER
- total_upvotes INTEGER
- total_downvotes INTEGER
- content_maturity TEXT
- genre_l1 TEXT
- scraped_at TIMESTAMPTZ

Primary key:

`(universe_id, chart_category, scraped_at)`

### scrape_runs

- id UUID
- category TEXT
- scraped_at TIMESTAMPTZ
- data JSONB

This table stores raw scraper responses.

### Database Constraints

- Do not modify existing tables, columns, primary keys, triggers, or database functions without explicit approval.
- Do not create additional database objects without explaining their purpose and obtaining approval.
- Do not assume a game appears in only one chart category.
- Account for the existing composite primary key when designing queries.

## 5. Security

The dashboard is publicly readable.

### game_stats

- Anonymous visitors may read records.
- Anonymous visitors must not be able to insert, update, or delete records.
- RLS is enabled.
- An existing public SELECT policy allows anonymous reads.

### scrape_runs

- Must not be accessible to anonymous or authenticated browser clients.
- RLS is enabled.
- No public access policies should be introduced.
- Preserve the existing trusted ingestion pipeline.

### Credentials

- Use the Supabase publishable key for browser-side access.
- Never expose the service-role key or other privileged credentials in client-side code.
- Never commit secrets or populated environment files.
- Use environment variables for configuration.


## Git and Pull Request Workflow

- Never implement feature work directly on main.
- Create a descriptive feature or fix branch.
- Keep changes scoped to the assigned task.
- Run relevant tests before pushing.
- Push completed work to the remote repository.
- Open a GitHub Pull Request targeting main.
- Include a summary of changes.
- Include tests executed and their results.
- Mention known issues and incomplete work.
- Never merge your own pull requests.
- Never force-push or rewrite shared branch history
  without explicit approval.

Do not claim a PR was created unless GitHub confirms it.

## 6. Coding Practices

- Use TypeScript.
- Prefer clear, readable, maintainable implementations.
- Avoid unnecessary classes, interfaces, abstractions, and design patterns.
- Do not introduce abstractions merely for the sake of architectural consistency.
- Prefer small, cohesive components and functions.
- Keep database queries and presentation concerns appropriately separated.
- Handle loading, empty, and error states.
- Avoid unnecessary data fetching and repeated database queries.

Do not rewrite existing implementations when a smaller modification is sufficient.

## 7. Agent Working Guidelines

- Inspect the existing project structure before making changes.
- Understand existing implementations before modifying them.
- Explain proposed architectural decisions and their tradeoffs.
- Work incrementally, completing one logical task at a time.
- Do not implement unrelated features without approval.
- Do not silently introduce new dependencies.
- Do not modify database schemas or security policies without approval.
- Do not overwrite working implementations with speculative replacements.
- Report modified files, important implementation decisions, and verification results after completing a task.

When uncertain about an architectural decision, explain the alternatives and ask before committing to a direction.

## 8. Development Workflow

Before considering a task complete:

- Run relevant lint checks.
- Run relevant tests when available.
- Run a production build when appropriate.
- Report any failures and unresolved issues.

Do not claim that something works unless it has been verified.

## Git and GitHub Operations

1. Never push to any remote without explicit user approval.
2. Never commit without explicit user approval.
3. Before requesting approval, show:
   - Current branch
   - Target remote and branch
   - Files changed
   - Git diff summary
   - Proposed commit message
4. Never force push.
5. Never amend existing commits without approval.
6. Never modify remote branches or repository settings without approval.
7. User approval applies only to the specific operation presented.
8. If changes occur after approval, request approval again.


## Data chart timespans
When creating a new chart/graph, each graph should contain a toggle for the span of the historical data to be seen, specifically the following:
- 3 hours
- daily 
- 3 days
- weekly
- monthly