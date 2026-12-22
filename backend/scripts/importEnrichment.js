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

const genresFilePath = "./data/genres.csv";
const platformsFilePath = "./data/platforms.csv";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const DRY_RUN = process.argv.includes("--dry-run");

// ---------------------------------------------------------------------------
// universe_id validation (shared rules for the import and future automation)
// ---------------------------------------------------------------------------

// Largest Roblox universe IDs seen in practice are well under 2^63-1, but the
// column is bigint, so enforce the Postgres bigint range explicitly.
const BIGINT_MIN = -(2n ** 63n);
const BIGINT_MAX = 2n ** 63n - 1n;

// Returns the ID as a decimal BigInt, or null when invalid. The reason is
// reported separately so callers can log WHY an ID was rejected.
export function validateUniverseId(raw) {
  // null / undefined / empty
  if (raw === null || raw === undefined) {
    return { ok: false, reason: "null_or_undefined" };
  }

  const str = String(raw).trim();
  if (str === "") {
    return { ok: false, reason: "empty_string" };
  }

  // malformed: digits only, no signs, no decimals, no exponent, no whitespace
  if (!/^\d+$/.test(str)) {
    return { ok: false, reason: "malformed" };
  }

  // zero
  if (/^0+$/.test(str)) {
    return { ok: false, reason: "zero" };
  }

  // Unsafe numeric conversions: compare as BigInt so IDs above
  // Number.MAX_SAFE_INTEGER keep full precision. We never do Number(raw).
  let value;
  try {
    value = BigInt(str);
  } catch {
    return { ok: false, reason: "malformed" };
  }

  // negative is impossible via the digits-only regex, but the bigint range
  // check guards against future callers passing BigInts directly.
  if (value < 0n) {
    return { ok: false, reason: "negative" };
  }
  if (value > BIGINT_MAX || value < BIGINT_MIN) {
    return { ok: false, reason: "out_of_bigint_range" };
  }

  return { ok: true, value };
}

// ---------------------------------------------------------------------------
// CSV parsing
// ---------------------------------------------------------------------------

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      values.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  values.push(current);
  return values;
}

// Genre CSV rows look like:  id,genre_l1,genre_l2
// Some appends accidentally glued a header onto a data line
// (e.g. "10780320827,Simulation,Physics Simid,genre_l1,genre_l2"), which the
// field-count check catches. Values "undefined"/"null" are treated as absent.
function normalizeCsvValue(value) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (trimmed === "" || trimmed === "undefined" || trimmed === "null") {
    return null;
  }
  return trimmed;
}

async function readGenres() {
  const rows = [];
  const rejected = [];

  const raw = await fs.readFile(genresFilePath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") continue;

    const fields = parseCsvLine(line);

    // Header lines that got appended into the data (with or without a glued
    // data prefix) are malformed records by field count and are reported.
    if (fields.length !== 3) {
      rejected.push({ line: index + 1, reason: "field_count", raw: line });
      continue;
    }

    const [idRaw, l1Raw, l2Raw] = fields.map(normalizeCsvValue);
    const idCheck = validateUniverseId(idRaw);

    if (!idCheck.ok) {
      rejected.push({ line: index + 1, reason: idCheck.reason, raw: line });
      continue;
    }

    rows.push({
      universeId: idCheck.value,
      genre_l1: l1Raw,
      genre_l2: l2Raw,
      line: index + 1,
    });
  }

  return { rows, rejected };
}

// Platform CSV rows look like:  universeId,desktop,mobile,tablet,console
function parseBoolean(value) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  return null; // anything else is treated as unknown, not silently dropped
}

async function readPlatforms() {
  const rows = [];
  const rejected = [];

  const raw = await fs.readFile(platformsFilePath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") continue;

    const fields = parseCsvLine(line);

    if (fields.length !== 5) {
      rejected.push({ line: index + 1, reason: "field_count", raw: line });
      continue;
    }

    const [idRaw, desktop, mobile, tablet, consoleEnabled] = fields;
    const idCheck = validateUniverseId(idRaw);

    if (!idCheck.ok) {
      rejected.push({ line: index + 1, reason: idCheck.reason, raw: line });
      continue;
    }

    rows.push({
      universeId: idCheck.value,
      desktop_enabled: parseBoolean(desktop),
      mobile_enabled: parseBoolean(mobile),
      tablet_enabled: parseBoolean(tablet),
      console_enabled: parseBoolean(consoleEnabled),
      line: index + 1,
    });
  }

  return { rows, rejected };
}

// ---------------------------------------------------------------------------
// Merge: one row per universe, preserving valid values from either source
// ---------------------------------------------------------------------------

function mergeRecords(genreRows, platformRows) {
  const byUniverseId = new Map();

  for (const genre of genreRows) {
    const existing = byUniverseId.get(genre.universeId);
    if (existing) {
      // duplicate genre row for the same universe: keep first, note conflict
      existing.duplicateGenreLines.push(genre.line);
      continue;
    }
    byUniverseId.set(genre.universeId, {
      universeId: genre.universeId,
      genre_l1: genre.genre_l1,
      genre_l2: genre.genre_l2,
      desktop_enabled: null,
      mobile_enabled: null,
      tablet_enabled: null,
      console_enabled: null,
      sourceLines: { genres: [genre.line], platforms: [] },
      duplicateGenreLines: [],
    });
  }

  for (const platform of platformRows) {
    const existing = byUniverseId.get(platform.universeId);

    if (!existing) {
      // platform data for a universe with no genre row: still valid,
      // enrichment is the union of both sources
      byUniverseId.set(platform.universeId, {
        universeId: platform.universeId,
        genre_l1: null,
        genre_l2: null,
        desktop_enabled: platform.desktop_enabled,
        mobile_enabled: platform.mobile_enabled,
        tablet_enabled: platform.tablet_enabled,
        console_enabled: platform.console_enabled,
        sourceLines: { genres: [], platforms: [platform.line] },
        duplicateGenreLines: [],
      });
      continue;
    }

    // Preserve valid values when one source has missing fields: only fill
    // each platform column, never overwrite a value with null.
    for (const key of [
      "desktop_enabled",
      "mobile_enabled",
      "tablet_enabled",
      "console_enabled",
    ]) {
      if (existing[key] === null && platform[key] !== null) {
        existing[key] = platform[key];
      }
    }
    existing.sourceLines.platforms.push(platform.line);
  }

  return [...byUniverseId.values()];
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
        .filter(([key, value]) => value === null)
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
