import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Browser-side Supabase client.
 *
 * Uses the publishable key only. Anonymous visitors get SELECT access to
 * game_stats through the existing RLS policy; scrape_runs stays unreachable.
 *
 * Created lazily on first query rather than at module scope so that `next
 * build` can prerender pages without the env vars present — CI builds run
 * with no Supabase configuration at all.
 */
let client: SupabaseClient | null = null;

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    if (client === null) {
      client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false } },
      );
    }
    return Reflect.get(client, prop, client);
  },
});
