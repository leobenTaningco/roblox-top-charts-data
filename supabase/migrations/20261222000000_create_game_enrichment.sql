-- Enrichment data for games seen in game_stats: genre info plus
-- platform availability. One row per universe, because enrichment is a
-- property of the game itself, not of a chart category.
--
-- Populated exclusively by the roblox-enrichment edge function using the
-- service role; anonymous visitors get read-only access, mirroring the
-- public SELECT policy on game_stats.

create table public.game_enrichment (
  universe_id     bigint primary key,
  genre_l1        text,
  genre_l2        text,
  desktop_enabled boolean,
  mobile_enabled  boolean,
  tablet_enabled  boolean,
  console_enabled boolean,
  enriched_at     timestamptz not null default now()
);

alter table public.game_enrichment enable row level security;

create policy "Public can read game enrichment"
  on public.game_enrichment
  for select
  to anon
  using (true);

-- Diff helper for the enrichment function: distinct UIDs that exist in
-- game_stats but have no game_enrichment row yet. game_stats has no unique
-- constraint on universe_id alone (composite PK), so this anti-join lives
-- in SQL instead of a client query.
create or replace function public.get_unenriched_universes(batch_size integer default 50)
returns table (uid bigint)
language sql
security definer
set search_path = ''
stable
as $$
  select distinct gs.universe_id as uid
  from public.game_stats as gs
  where not exists (
    select 1
    from public.game_enrichment as ge
    where ge.universe_id = gs.universe_id
  )
  order by gs.universe_id
  limit least(greatest(coalesce(batch_size, 50), 1), 200)
$$;

-- Service role only; the enrichment function is the intended caller.
-- Supabase default privileges grant EXECUTE to anon/authenticated on new
-- functions, so revoke those roles explicitly rather than only PUBLIC.
revoke execute on function public.get_unenriched_universes(integer)
  from public, anon, authenticated;
grant execute on function public.get_unenriched_universes(integer)
  to service_role;
