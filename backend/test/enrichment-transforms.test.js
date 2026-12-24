// Unit tests for the pure enrichment transform utilities.
// These run with node:test (no extra dependency) and never touch the
// filesystem, environment, or Supabase.

import test from "node:test";
import assert from "node:assert/strict";
import {
  BIGINT_MAX,
  BIGINT_MIN,
  mergeRecords,
  normalizeCsvValue,
  parseBoolean,
  parseCsvLine,
  readGenreRows,
  readPlatformRows,
  validateUniverseId,
} from "../lib/enrichment-transforms.js";

// ---------------------------------------------------------------------------
// validateUniverseId
// ---------------------------------------------------------------------------

test("validateUniverseId accepts a normal decimal string", () => {
  assert.deepEqual(validateUniverseId("12345"), {
    ok: true,
    value: 12345n,
  });
});

test("validateUniverseId accepts IDs above Number.MAX_SAFE_INTEGER", () => {
  const id = "9223372036854775806"; // one below bigint max
  const result = validateUniverseId(id);
  assert.equal(result.ok, true);
  assert.equal(result.value, 9223372036854775806n);
});

test("validateUniverseId accepts a BigInt input within range", () => {
  assert.deepEqual(validateUniverseId(42n), { ok: true, value: 42n });
});

test("validateUniverseId rejects null, undefined, and empty", () => {
  assert.equal(validateUniverseId(null).reason, "null_or_undefined");
  assert.equal(validateUniverseId(undefined).reason, "null_or_undefined");
  assert.equal(validateUniverseId("").reason, "empty_string");
  assert.equal(validateUniverseId("   ").reason, "empty_string");
});

test("validateUniverseId rejects malformed strings", () => {
  for (const raw of ["abc", "12a", "-5", "1.5", "1e5", "+1", "1,2"]) {
    assert.equal(validateUniverseId(raw).reason, "malformed", `input: ${raw}`);
  }
});

test("validateUniverseId trims surrounding whitespace before validating", () => {
  assert.equal(validateUniverseId(" 42 ").ok, true);
  assert.deepEqual(validateUniverseId(" 42 "), { ok: true, value: 42n });
});

test("validateUniverseId rejects negative values via the digits-only rule", () => {
  // String(-1n) is "-1", which the digits-only regex rejects before the
  // dedicated negative check is reached, so the reason is "malformed".
  assert.equal(validateUniverseId(-1n).reason, "malformed");
  // BIGINT_MIN is negative, so it is likewise rejected as malformed even
  // though it is inside the Postgres bigint range.
  assert.equal(validateUniverseId(BIGINT_MIN).reason, "malformed");
});

test("validateUniverseId rejects zero", () => {
  assert.equal(validateUniverseId("0").reason, "zero");
  assert.equal(validateUniverseId("000").reason, "zero");
  assert.equal(validateUniverseId(0n).reason, "zero");
});

test("validateUniverseId rejects values beyond the Postgres bigint range", () => {
  assert.equal(
    validateUniverseId(BIGINT_MAX + 1n).reason,
    "out_of_bigint_range",
  );
});

// ---------------------------------------------------------------------------
// parseCsvLine
// ---------------------------------------------------------------------------

test("parseCsvLine splits plain comma-separated fields", () => {
  assert.deepEqual(parseCsvLine("a,b,c"), ["a", "b", "c"]);
});

test("parseCsvLine keeps quoted commas intact", () => {
  assert.deepEqual(parseCsvLine('a,"b,c",d'), ["a", "b,c", "d"]);
});

test("parseCsvLine unescapes doubled quotes inside quoted fields", () => {
  assert.deepEqual(parseCsvLine('"say ""hi""",x'), ['say "hi"', "x"]);
});

test("parseCsvLine handles empty fields and trailing separators", () => {
  assert.deepEqual(parseCsvLine("a,,c"), ["a", "", "c"]);
  assert.deepEqual(parseCsvLine("a,"), ["a", ""]);
});

test("parseCsvLine returns a single field for a line with no separator", () => {
  assert.deepEqual(parseCsvLine("solo"), ["solo"]);
});

// ---------------------------------------------------------------------------
// normalizeCsvValue
// ---------------------------------------------------------------------------

test("normalizeCsvValue trims surrounding whitespace", () => {
  assert.equal(normalizeCsvValue("  Simulation  "), "Simulation");
});

test("normalizeCsvValue maps empty, undefined and null sentinels to null", () => {
  assert.equal(normalizeCsvValue(""), null);
  assert.equal(normalizeCsvValue("   "), null);
  assert.equal(normalizeCsvValue("undefined"), null);
  assert.equal(normalizeCsvValue("null"), null);
  assert.equal(normalizeCsvValue(undefined), null);
  assert.equal(normalizeCsvValue(null), null);
});

test("normalizeCsvValue keeps real values untouched", () => {
  assert.equal(normalizeCsvValue("null Island"), "null Island");
  assert.equal(normalizeCsvValue("0"), "0");
});

// ---------------------------------------------------------------------------
// parseBoolean
// ---------------------------------------------------------------------------

test("parseBoolean maps true/false case-insensitively", () => {
  assert.equal(parseBoolean("true"), true);
  assert.equal(parseBoolean("True"), true);
  assert.equal(parseBoolean("FALSE"), false);
  assert.equal(parseBoolean(" false "), false);
});

test("parseBoolean maps unknown values to null, not false", () => {
  assert.equal(parseBoolean("yes"), null);
  assert.equal(parseBoolean("1"), null);
  assert.equal(parseBoolean(""), null);
  assert.equal(parseBoolean(undefined), null);
});

// ---------------------------------------------------------------------------
// readGenreRows
// ---------------------------------------------------------------------------

test("readGenreRows parses valid id,genre_l1,genre_l2 lines", () => {
  const { rows, rejected } = readGenreRows(
    "10780320827,Simulation,Physics Sim\n4778845442,Strategy,Tower Defense\n",
  );

  assert.equal(rejected.length, 0);
  assert.deepEqual(rows, [
    {
      universeId: 10780320827n,
      genre_l1: "Simulation",
      genre_l2: "Physics Sim",
      line: 1,
    },
    {
      universeId: 4778845442n,
      genre_l1: "Strategy",
      genre_l2: "Tower Defense",
      line: 2,
    },
  ]);
});

test("readGenreRows rejects glued header lines by field count", () => {
  const { rows, rejected } = readGenreRows(
    "10780320827,Simulation,Physics Simid,genre_l1,genre_l2\n",
  );

  assert.equal(rows.length, 0);
  assert.deepEqual(rejected, [
    {
      line: 1,
      reason: "field_count",
      raw: "10780320827,Simulation,Physics Simid,genre_l1,genre_l2",
    },
  ]);
});

test("readGenreRows rejects invalid IDs with the specific reason", () => {
  const { rows, rejected } = readGenreRows(
    "0,undefined,undefined\nnotanid,Simulation,\n",
  );

  assert.equal(rows.length, 0);
  assert.equal(rejected[0].reason, "zero");
  assert.equal(rejected[1].reason, "malformed");
});

test("readGenreRows treats undefined/null/empty genre fields as absent", () => {
  const { rows } = readGenreRows("42,undefined,null\n");
  assert.deepEqual(rows, [
    { universeId: 42n, genre_l1: null, genre_l2: null, line: 1 },
  ]);
});

test("readGenreRows skips blank lines but keeps line numbers stable", () => {
  const { rows } = readGenreRows("\n42,Simulation,\n\n43,Strategy,\n");
  assert.deepEqual(
    rows.map((r) => [r.universeId, r.line]),
    [
      [42n, 2],
      [43n, 4],
    ],
  );
});

test("readGenreRows handles CRLF line endings", () => {
  const { rows, rejected } = readGenreRows("42,Simulation,X\r\n43,Strategy,Y\r\n");
  assert.equal(rejected.length, 0);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].genre_l2, "Y");
});

// ---------------------------------------------------------------------------
// readPlatformRows
// ---------------------------------------------------------------------------

test("readPlatformRows parses valid universeId + four platform flags", () => {
  const { rows, rejected } = readPlatformRows(
    "42,true,true,false,true\n43,false,false,false,false\n",
  );

  assert.equal(rejected.length, 0);
  assert.deepEqual(rows, [
    {
      universeId: 42n,
      desktop_enabled: true,
      mobile_enabled: true,
      tablet_enabled: false,
      console_enabled: true,
      line: 1,
    },
    {
      universeId: 43n,
      desktop_enabled: false,
      mobile_enabled: false,
      tablet_enabled: false,
      console_enabled: false,
      line: 2,
    },
  ]);
});

test("readPlatformRows rejects rows without exactly five fields", () => {
  const { rejected } = readPlatformRows("42,true,true\n");
  assert.equal(rejected[0].reason, "field_count");
});

test("readPlatformRows maps unknown flag values to null", () => {
  const { rows } = readPlatformRows("42,true,bogus,undefined,\n");
  assert.deepEqual(
    rows[0],
    {
      universeId: 42n,
      desktop_enabled: true,
      mobile_enabled: null,
      tablet_enabled: null,
      console_enabled: null,
      line: 1,
    },
  );
});

test("readPlatformRows rejects malformed universe IDs", () => {
  const { rejected } = readPlatformRows("x1,true,true,true,true\n");
  assert.equal(rejected[0].reason, "malformed");
});

// ---------------------------------------------------------------------------
// mergeRecords
// ---------------------------------------------------------------------------

test("mergeRecords unions genre and platform data for the same universe", () => {
  const merged = mergeRecords(
    [{ universeId: 42n, genre_l1: "Simulation", genre_l2: null, line: 1 }],
    [{
      universeId: 42n,
      desktop_enabled: true,
      mobile_enabled: null,
      tablet_enabled: null,
      console_enabled: false,
      line: 2,
    }],
  );

  assert.deepEqual(merged, [{
    universeId: 42n,
    genre_l1: "Simulation",
    genre_l2: null,
    desktop_enabled: true,
    mobile_enabled: null,
    tablet_enabled: null,
    console_enabled: false,
    sourceLines: { genres: [1], platforms: [2] },
    duplicateGenreLines: [],
  }]);
});

test("mergeRecords keeps platform-only universes", () => {
  const merged = mergeRecords([], [{
    universeId: 7n,
    desktop_enabled: null,
    mobile_enabled: true,
    tablet_enabled: null,
    console_enabled: null,
    line: 3,
  }]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0].genre_l1, null);
  assert.equal(merged[0].mobile_enabled, true);
  assert.deepEqual(merged[0].sourceLines, { genres: [], platforms: [3] });
});

test("mergeRecords never overwrites an existing value with null", () => {
  const merged = mergeRecords(
    [{ universeId: 9n, genre_l1: "Strategy", genre_l2: null, line: 1 }],
    [
      {
        universeId: 9n,
        desktop_enabled: null,
        mobile_enabled: null,
        tablet_enabled: null,
        console_enabled: null,
        line: 2,
      },
      {
        universeId: 9n,
        desktop_enabled: false,
        mobile_enabled: true,
        tablet_enabled: null,
        console_enabled: null,
        line: 3,
      },
    ],
  );

  const row = merged[0];
  // The all-null platform row ran first, so nothing was available to fill;
  // the second row then fills desktop/mobile. A null must never clobber a
  // value that was already set.
  assert.equal(row.desktop_enabled, false);
  assert.equal(row.mobile_enabled, true);
});

test("mergeRecords records duplicate genre rows, first wins", () => {
  const merged = mergeRecords(
    [
      { universeId: 5n, genre_l1: "First", genre_l2: null, line: 1 },
      { universeId: 5n, genre_l1: "Second", genre_l2: null, line: 8 },
    ],
    [],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0].genre_l1, "First");
  assert.deepEqual(merged[0].duplicateGenreLines, [8]);
});

test("mergeRecords fills genre-only universes with null platform fields", () => {
  const merged = mergeRecords(
    [{ universeId: 3n, genre_l1: "Obby", genre_l2: "Tower", line: 2 }],
    [],
  );

  assert.deepEqual(merged[0].sourceLines, { genres: [2], platforms: [] });
  assert.equal(merged[0].desktop_enabled, null);
  assert.equal(merged[0].console_enabled, null);
});
