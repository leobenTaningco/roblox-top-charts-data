-- Follow-up to 20261222000000: Supabase default privileges grant EXECUTE on
-- new functions to anon/authenticated in addition to PUBLIC, so the revoke in
-- the base migration did not fully cover them. This restricts
-- get_unenriched_universes to the service role only, as intended.

revoke execute on function public.get_unenriched_universes(integer)
  from public, anon, authenticated;
grant execute on function public.get_unenriched_universes(integer)
  to service_role;
