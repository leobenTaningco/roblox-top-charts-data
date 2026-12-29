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

## Data chart timespans

When creating a new chart/graph, each graph should contain a toggle for the span of the historical data to be seen, specifically the following:
- 3 hours
- daily 
- 3 days
- weekly
- monthly
