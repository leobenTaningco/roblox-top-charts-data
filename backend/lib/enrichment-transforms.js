// Pure data-transformation utilities shared by the enrichment import
// (scripts/importEnrichment.js) and its automated tests.
//
// Nothing in this module touches the filesystem, environment, or Supabase, so
// it can be unit-tested independently of any external service (see test/).

// ---------------------------------------------------------------------------
// universe_id validation (shared rules for the import and future automation)
// ---------------------------------------------------------------------------

// Largest Roblox universe IDs seen in practice are well under 2^63-1, but the
// column is bigint, so enforce the Postgres bigint range explicitly.
export const BIGINT_MIN = -(2n ** 63n);
export const BIGINT_MAX = 2n ** 63n - 1n;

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

export function parseCsvLine(line) {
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
export function normalizeCsvValue(value) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (trimmed === "" || trimmed === "undefined" || trimmed === "null") {
    return null;
  }
  return trimmed;
}

// Genre CSV rows look like:  id,genre_l1,genre_l2
// Header lines that got appended into the data (with or without a glued
// data prefix) are malformed records by field count and are rejected with
// reason "field_count".
export function readGenreRows(rawText) {
  const rows = [];
  const rejected = [];

  const lines = rawText.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") continue;

    const fields = parseCsvLine(line);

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

export function parseBoolean(value) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  return null; // anything else is treated as unknown, not silently dropped
}

// Platform CSV rows look like:  universeId,desktop,mobile,tablet,console
export function readPlatformRows(rawText) {
  const rows = [];
  const rejected = [];

  const lines = rawText.split(/\r?\n/);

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

export function mergeRecords(genreRows, platformRows) {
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
