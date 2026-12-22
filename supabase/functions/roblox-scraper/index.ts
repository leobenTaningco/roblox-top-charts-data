import { createClient } from "npm:@supabase/supabase-js@2";
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const categories = [
  "top-trending",
  "up-and-coming",
  "top-playing-now",
  "top-earning",
];

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const secretKeys = JSON.parse(
  Deno.env.get("SUPABASE_SECRET_KEYS")!
);

const supabaseAdmin = createClient(
  supabaseUrl,
  secretKeys.default
);

export default {
  fetch: withSupabase(
    { auth: ["publishable", "secret"] },
    async (req, ctx) => {
      try {
        // 1. Get Roblox session ID
        const robloxURL =
          "https://www.roblox.com/charts/most-popular?age=all&country=all&device=all";

        const res = await fetch(robloxURL);

        if (!res.ok) {
          throw new Error(`Roblox HTTP error: ${res.status}`);
        }

        const header = await res.text();

        const sessID = header.match(
          /<head[^>]*data-machine-id="([^"]+)"/
        )?.[1];

        if (!sessID) {
          throw new Error("No session ID found");
        }

        // 2. Scrape categories
        const results = [];
        const errors = [];

        for (const category of categories) {
          try {
            console.log(`Scraping: ${category}`);

            const params = new URLSearchParams({
              age: "all",
              country: "all",
              device: "all",
              sessionid: sessID,
              sortID: category,
            });

            const url =
              `https://apis.roblox.com/explore-api/v1/get-sort-content?${params}`;

            const response = await fetch(url, {
              headers: {
                Accept: "application/json",
              },
            });

            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();

            results.push({
              category,
              scraped_at: new Date().toISOString(),
              data,
            });

            console.log(`Successfully scraped: ${category}`);

          } catch (error) {
            const message = error instanceof Error
              ? error.message
              : String(error);

            console.error(`Failed ${category}: ${message}`);

            errors.push({
              category,
              error: message,
            });
          }
        }

        if (results.length > 0) {
          const { error: dbError } = await supabaseAdmin
              .from("scrape_runs")
              .insert(results);

          if (dbError) {
              throw new Error(`Database insert failed: ${dbError.message}`);
          }
        }

        // 3. Trigger enrichment for any new universes. Fire-and-forget with
        // a small wait: a failure here must not fail the scrape itself, and
        // the next scheduled scrape retries it anyway.
        let enrichment = null;

        if (results.length > 0) {
          try {
            const enrichmentUrl =
              `${supabaseUrl}/functions/v1/roblox-enrichment`;

            const enrichmentRes = await fetch(enrichmentUrl, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${secretKeys.default}`,
                apikey: secretKeys.default,
                "Content-Type": "application/json",
              },
            });

            enrichment = {
              status: enrichmentRes.status,
              // Bounded read: the enrichment response is small, but never
              // trust an unbounded body from a network call.
              body: (await enrichmentRes.text()).slice(0, 500),
            };

            console.log(`Enrichment trigger status: ${enrichmentRes.status}`);
          } catch (error) {
            const message = error instanceof Error
              ? error.message
              : String(error);

            console.error(`Enrichment trigger failed: ${message}`);
            enrichment = { error: message };
          }
        }

        // 4. Return results instead of writing files
        return Response.json({
          success: results.length > 0,
          successful_categories: results.length,
          failed_categories: errors.length,
          saved_records: results.length,
          results,
          errors,
          enrichment,
        }, {
          status: results.length > 0 ? 200 : 502,
        });

      } catch (error) {
        const message = error instanceof Error
          ? error.message
          : String(error);

        console.error(`Scraper initialization failed: ${message}`);

        return Response.json({
          success: false,
          error: message,
        }, {
          status: 500,
        });
      }
    }
  ),
};
