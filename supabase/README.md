# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Roblox enrichment

The `roblox-enrichment` Edge Function finds valid universe IDs in
`game_stats` that do not yet have a `game_enrichment` row, fetches genre and
platform data from Roblox, and upserts the mapped fields into the existing
`game_enrichment` table. It does not read CSV files or modify `game_stats`.
The function requires the `ROBLOX_API_KEY` Edge Function secret and only
accepts secret-key authenticated requests. The scraper triggers it after
successfully saving a scrape.
