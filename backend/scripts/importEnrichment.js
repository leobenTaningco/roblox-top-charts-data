// One-time, repeatable import of historical enrichment data from the local
// CSVs (data/genres.csv, data/platforms.csv) into public.game_enrichment.
//
// Usage:
//   node scripts/importEnrichment.js --dry-run   # report only, no writes
//   node scripts/importEnrichment.js             # apply upserts
//
// Requires SUPABASE_SERVICE_ROLE_KEY in scraperLogic/.env (never commit it).
// The service key is used because game_enrichment must not accept anonymous
// writes. Reads against game_stats for cross-checking use the publishable
// anon key, which is public by design.
//
// Roblox API responses (and therefore these CSVs) can contain invalid
// universe identifiers: null, zero, empty, malformed strings, or values that
// lose precision in a JS Number. Every ID is validated with BigInt-safe
// checks before any lookup or write; rejected IDs are reported, never
// silently discarded.

import "dotenv/config";
import fs from "node:fs/promises";
import {
  mergeRecords,
  readGenreRows,
  readPlatformRows,
} from "../lib/enrichment-transforms.js";

const genresFilePath = "./data/genres.csv";
const platformsFilePath = "./data/platforms.csv";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const DRY_RUN = process.argv.includes("--dry-run");

// ---------------------------------------------------------------------------
// CSV reading (filesystem wrapper around the pure transforms in lib/)
// ---------------------------------------------------------------------------

async function readGenres() {
  const raw = await fs.readFile(genresFilePath, "utf8");
  return readGenreRows(raw);
}

async function readPlatforms() {
  const raw = await fs.readFile(platformsFilePath, "utf8");
  return readPlatformRows(raw);
}

// ---------------------------------------------------------------------------
// Dry-run reporting
// ---------------------------------------------------------------------------

function report({ genreRows, genreRejected, platformRows, platformRejected, merged, statsUids }) {
  const genreOnly = merged.filter((r) => r.sourceLines.platforms.length === 0);
  const platformOnly = merged.filter((r) => r.sourceLines.genres.length === 0);
  const complete = merged.filter(
    (r) =>
      r.sourceLines.genres.length > 0 && r.sourceLines.platforms.length > 0,
  );

  console.log("=== Dry-run report ===");
  console.log(`Mode: ${DRY_RUN ? "DRY RUN (no writes)" : "APPLY (upserts will run)"}`);
  console.log("");
  console.log("Parsed rows:");
  console.log(`  genres.csv:     ${genreRows.length} valid rows`);
  console.log(`  platforms.csv:  ${platformRows.length} valid rows`);
  console.log("");
  console.log("Rejected rows:");
  console.log(`  genres.csv:     ${genreRejected.length}`);
  console.log(`  platforms.csv:  ${platformRejected.length}`);
  for (const r of [...genreRejected, ...platformRejected]) {
    console.log(`    line ${r.line} [${r.reason}]: ${JSON.stringify(r.raw)}`);
  }
  console.log("");
  console.log("Merged records by completeness:");
  console.log(`  genre + platform: ${complete.length}`);
  console.log(`  genre only:       ${genreOnly.length}`);
  console.log(`  platform only:    ${platformOnly.length}`);
  console.log(`  total to upsert:  ${merged.length}`);
  console.log("");

  const duplicateGenres = merged.filter((r) => r.duplicateGenreLines.length > 0);
  if (duplicateGenres.length > 0) {
    console.log("Duplicate genre rows (first occurrence wins):");
    for (const r of duplicateGenres) {
      console.log(`  universe ${r.universeId}: also at lines ${r.duplicateGenreLines.join(", ")}`);
    }
    console.log("");
  }

  const withAnyNull = merged.filter((r) =>
    Object.values(r).some((v) => v === null),
  );
  if (withAnyNull.length > 0) {
    console.log(`Records with at least one null field: ${withAnyNull.length}`);
    for (const r of withAnyNull.slice(0, 20)) {
      const nulls = Object.entries(r)
        .filter(([, value]) => value === null)
        .map(([key]) => key)
        .join(", ");
      console.log(`  universe ${r.universeId}: missing ${nulls}`);
    }
    if (withAnyNull.length > 20) {
      console.log(`  ... and ${withAnyNull.length - 20} more`);
    }
    console.log("");
  }

  if (statsUids) {
    const statsSet = new Set(statsUids.map((uid) => uid.toString()));
    const mergedSet = new Set(merged.map((r) => r.universeId.toString()));

    const inStatsNotImported = [...statsSet].filter((uid) => !mergedSet.has(uid));
    const importedNotInStats = [...mergedSet].filter((uid) => !statsSet.has(uid));

    console.log("Cross-check against public.game_stats (anon read):");
    console.log(`  distinct UIDs in game_stats:       ${statsSet.size}`);
    console.log(`  UIDs in game_stats not in import:  ${inStatsNotImported.length}`);
    if (inStatsNotImported.length > 0) {
      console.log(`    ${inStatsNotImported.slice(0, 20).join(", ")}${inStatsNotImported.length > 20 ? " ..." : ""}`);
    }
    console.log(`  UIDs in import not in game_stats:  ${importedNotInStats.length}`);
    if (importedNotInStats.length > 0) {
      console.log(`    ${importedNotInStats.slice(0, 20).join(", ")}${importedNotInStats.length > 20 ? " ..." : ""}`);
    }
    console.log("");
  }

  console.log("Proposed upsert payload (first 10):");
  for (const r of merged.slice(0, 10)) {
    console.log(
      `  universe_id=${r.universeId} genre_l1=${JSON.stringify(r.genre_l1)} genre_l2=${JSON.stringify(r.genre_l2)} desktop=${r.desktop_enabled} mobile=${r.mobile_enabled} tablet=${r.tablet_enabled} console=${r.console_enabled}`,
    );
  }
  if (merged.length > 10) {
    console.log(`  ... and ${merged.length - 10} more`);
  }
}

// ---------------------------------------------------------------------------
// Supabase access
// ---------------------------------------------------------------------------

// game_enrichment writes must use the service role (no anon write policy).
// The key never leaves this process and is never logged or committed; .env is
// already gitignored in scraperLogic/.
function createAdminClient() {
  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in scraperLogic/.env (service key only, never commit)",
    );
  }

  // Lazy import so --dry-run works without the dependency when unneeded.
  return import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
}

async function createAnonClient() {
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return null; // cross-check is optional
  }
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function fetchStatsUniverseIds(anonClient) {
  if (!anonClient) return null;

  const uids = [];
  let from = 0;
  const pageSize = 1000;

  // game_stats has no unique index on universe_id alone, so paginate the
  // column and dedupe client-side. ~428 distinct values today.
  for (;;) {
    const { data, error } = await anonClient
      .from("game_stats")
      .select("universe_id")
      .range(from, from + pageSize - 1);

    if (error) {
      console.log(`Could not cross-check game_stats (non-fatal): ${error.message}`);
      return null;
    }
    if (!data || data.length === 0) break;

    uids.push(...data.map((row) => String(row.universe_id)));
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return [...new Set(uids)];
}

async function applyUpsert(merged) {
  const admin = await createAdminClient();

  // Payload as strings for universe_id: supabase-js serializes BigInt by
  // throwing, and strings are unambiguous for a bigint column. Numbers would
  // risk precision loss above 2^53.
  const payload = merged.map((r) => ({
    universe_id: r.universeId.toString(),
    genre_l1: r.genre_l1,
    genre_l2: r.genre_l2,
    desktop_enabled: r.desktop_enabled,
    mobile_enabled: r.mobile_enabled,
    tablet_enabled: r.tablet_enabled,
    console_enabled: r.console_enabled,
  }));

  const batchSize = 500;
  let upserted = 0;

  for (let i = 0; i < payload.length; i += batchSize) {
    const batch = payload.slice(i, i + batchSize);

    const { error, count } = await admin
      .from("game_enrichment")
      .upsert(batch, { onConflict: "universe_id" })
      .select("universe_id", { count: "exact", head: true });

    if (error) {
      throw new Error(`Upsert failed at batch ${i / batchSize}: ${error.message}`);
    }

    upserted += count ?? batch.length;
    console.log(`Upserted ${upserted}/${payload.length}`);
  }

  return upserted;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const { rows: genreRows, rejected: genreRejected } = await readGenres();
  const { rows: platformRows, rejected: platformRejected } = await readPlatforms();

  const merged = mergeRecords(genreRows, platformRows);

  // Optional cross-check: read-only anon query against game_stats so the
  // dry run can show UIDs the import does not cover.
  const anonClient = await createAnonClient();
  const statsUids = await fetchStatsUniverseIds(anonClient);

  report({ genreRows, genreRejected, platformRows, platformRejected, merged, statsUids });

  if (DRY_RUN) {
    console.log("\nDry run complete. No writes were made.");
    return;
  }

  const upserted = await applyUpsert(merged);
  console.log(`\nDone. Upserted ${upserted} records into public.game_enrichment.`);
}

main().catch((error) => {
  console.error(`Import failed: ${error.message}`);
  process.exitCode = 1;
});
