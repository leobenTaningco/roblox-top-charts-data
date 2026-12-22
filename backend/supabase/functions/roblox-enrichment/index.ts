import { createClient } from "npm:@supabase/supabase-js@2";
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const BATCH_SIZE = 50;
const REQUEST_DELAY_MS = 750;
const OVERALL_DEADLINE_MS = 120_000;
const BIGINT_MAX = 9_223_372_036_854_775_807n;

function getRequiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`${name} must be configured`);
  }
  return value;
}

const supabaseUrl = getRequiredEnv("SUPABASE_URL");
const secretKeysValue = getRequiredEnv("SUPABASE_SECRET_KEYS");
const robloxApiKey = getRequiredEnv("ROBLOX_API_KEY");

const secretKeys = JSON.parse(secretKeysValue);
const serviceRoleKey = secretKeys.default;

if (typeof serviceRoleKey !== "string" || serviceRoleKey.length === 0) {
  throw new Error("SUPABASE_SECRET_KEYS must contain the default secret key");
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

type IdValidation =
  | { ok: true; value: string }
  | { ok: false; reason: string };

function validateUniverseId(raw: unknown): IdValidation {
  if (raw === null || raw === undefined) {
    return { ok: false, reason: "null_or_undefined" };
  }

  if (typeof raw === "number") {
    if (!Number.isSafeInteger(raw)) {
      return { ok: false, reason: "unsafe_number" };
    }
    if (raw <= 0) {
      return { ok: false, reason: raw === 0 ? "zero" : "negative" };
    }
    return { ok: true, value: String(raw) };
  }

  if (typeof raw !== "string" && typeof raw !== "bigint") {
    return { ok: false, reason: "malformed" };
  }

  const text = String(raw);
  if (text.length === 0) {
    return { ok: false, reason: "empty_string" };
  }
  if (/^-\d+$/.test(text)) {
    return { ok: false, reason: "negative" };
  }
  if (!/^\d+$/.test(text)) {
    return { ok: false, reason: "malformed" };
  }

  let value: bigint;
  try {
    value = BigInt(text);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (value === 0n) {
    return { ok: false, reason: "zero" };
  }
  if (value > BIGINT_MAX) {
    return { ok: false, reason: "out_of_bigint_range" };
  }

  return { ok: true, value: value.toString() };
}

function rejectedIdentifier(raw: unknown, reason: string) {
  const value = typeof raw === "string" ? raw.slice(0, 128) : String(raw);
  return { value, type: raw === null ? "null" : typeof raw, reason };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchGenres(
  universeIds: string[],
  rejected: ReturnType<typeof rejectedIdentifier>[],
) {
  const genreByUniverseId = new Map<
    string,
    { genre_l1: string | null; genre_l2: string | null }
  >();

  for (let i = 0; i < universeIds.length; i += BATCH_SIZE) {
    const batch = universeIds.slice(i, i + BATCH_SIZE);
    const params = new URLSearchParams({ universeIds: batch.join(",") });
    const response = await fetch(
      `https://games.roblox.com/v1/games?${params}`,
      { headers: { "x-api-key": robloxApiKey } },
    );

    if (!response.ok) {
      throw new Error(`Genre fetch failed: HTTP ${response.status}`);
    }

    const body = await response.json();
    const games = Array.isArray(body?.data) ? body.data : [];
    const requestedIds = new Set(batch);

    for (const game of games) {
      const idCheck = validateUniverseId(game?.id);
      if (!idCheck.ok) {
        rejected.push(rejectedIdentifier(game?.id, idCheck.reason));
        continue;
      }
      if (!requestedIds.has(idCheck.value)) {
        rejected.push(rejectedIdentifier(game.id, "not_requested"));
        continue;
      }

      genreByUniverseId.set(idCheck.value, {
        genre_l1: typeof game.genre_l1 === "string" ? game.genre_l1 : null,
        genre_l2: typeof game.genre_l2 === "string" ? game.genre_l2 : null,
      });
    }

    if (i + BATCH_SIZE < universeIds.length) {
      await sleep(REQUEST_DELAY_MS);
    }
  }

  return genreByUniverseId;
}

type PlatformResult =
  | {
    kind: "available";
    data: {
      desktop_enabled: boolean | null;
      mobile_enabled: boolean | null;
      tablet_enabled: boolean | null;
      console_enabled: boolean | null;
    };
  }
  | { kind: "not_found" }
  | { kind: "rate_limited" };

async function fetchPlatform(universeId: string): Promise<PlatformResult> {
  const response = await fetch(
    `https://apis.roblox.com/cloud/v2/universes/${universeId}`,
    { headers: { "x-api-key": robloxApiKey } },
  );

  if (response.status === 429) return { kind: "rate_limited" };
  if (response.status === 404) return { kind: "not_found" };
  if (!response.ok) {
    throw new Error(
      `Platform fetch failed for ${universeId}: HTTP ${response.status}`,
    );
  }

  const data = await response.json();
  return {
    kind: "available",
    data: {
      desktop_enabled: typeof data.desktopEnabled === "boolean"
        ? data.desktopEnabled
        : null,
      mobile_enabled: typeof data.mobileEnabled === "boolean"
        ? data.mobileEnabled
        : null,
      tablet_enabled: typeof data.tabletEnabled === "boolean"
        ? data.tabletEnabled
        : null,
      console_enabled: typeof data.consoleEnabled === "boolean"
        ? data.consoleEnabled
        : null,
    },
  };
}

export default {
  fetch: withSupabase(
    { auth: ["secret"] },
    async () => {
      const startedAt = Date.now();
      const rejected: ReturnType<typeof rejectedIdentifier>[] = [];

      try {
        const { data: missing, error: diffError } = await supabaseAdmin
          .rpc("get_unenriched_universes", { batch_size: BATCH_SIZE });

        if (diffError) {
          throw new Error(`Diff query failed: ${diffError.message}`);
        }

        const universeIds: string[] = [];
        for (const row of missing ?? []) {
          const idCheck = validateUniverseId(row?.uid);
          if (!idCheck.ok) {
            rejected.push(rejectedIdentifier(row?.uid, idCheck.reason));
          } else {
            universeIds.push(idCheck.value);
          }
        }

        const uniqueUniverseIds = [...new Set(universeIds)];
        if (uniqueUniverseIds.length === 0) {
          if (rejected.length > 0) {
            console.warn(
              `Rejected ${rejected.length} invalid universe identifiers`,
              rejected,
            );
          }

          return Response.json({
            success: true,
            processed: 0,
            missing_enrichment_records: 0,
            unenriched_universe_ids: [],
            rejected_identifier_count: rejected.length,
            rejected_identifiers: rejected,
            message: "Nothing to enrich",
          });
        }

        const genreByUniverseId = await fetchGenres(
          uniqueUniverseIds,
          rejected,
        );
        const rows: Record<string, string | boolean | null>[] = [];
        let rateLimited = false;
        let deadlineHit = false;
        let platformNotFound = 0;

        for (let i = 0; i < uniqueUniverseIds.length; i++) {
          if (Date.now() - startedAt > OVERALL_DEADLINE_MS) {
            deadlineHit = true;
            break;
          }

          const universeId = uniqueUniverseIds[i];
          const platform = await fetchPlatform(universeId);
          if (platform.kind === "rate_limited") {
            rateLimited = true;
            break;
          }

          if (platform.kind === "not_found") {
            platformNotFound++;
          }

          const genre = genreByUniverseId.get(universeId);
          rows.push({
            universe_id: universeId,
            genre_l1: genre?.genre_l1 ?? null,
            genre_l2: genre?.genre_l2 ?? null,
            ...(platform.kind === "available" ? platform.data : {
              desktop_enabled: null,
              mobile_enabled: null,
              tablet_enabled: null,
              console_enabled: null,
            }),
          });

          if (i < uniqueUniverseIds.length - 1) {
            await sleep(REQUEST_DELAY_MS);
          }
        }

        if (rows.length > 0) {
          const { error: upsertError } = await supabaseAdmin
            .from("game_enrichment")
            .upsert(rows, { onConflict: "universe_id" });

          if (upsertError) {
            throw new Error(`Enrichment upsert failed: ${upsertError.message}`);
          }
        }

        if (rejected.length > 0) {
          console.warn(
            `Rejected ${rejected.length} invalid or unexpected universe identifiers`,
            rejected,
          );
        }

        return Response.json({
          success: true,
          processed: rows.length,
          missing_enrichment_records: uniqueUniverseIds.length,
          unenriched_universe_ids: uniqueUniverseIds,
          remaining_in_batch: uniqueUniverseIds.length - rows.length,
          rate_limited: rateLimited,
          deadline_hit: deadlineHit,
          platform_data_not_found: platformNotFound,
          rejected_identifier_count: rejected.length,
          rejected_identifiers: rejected,
          elapsed_ms: Date.now() - startedAt,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Enrichment failed: ${message}`);

        return Response.json({
          success: false,
          error: message,
          rejected_identifier_count: rejected.length,
          rejected_identifiers: rejected,
        }, { status: 500 });
      }
    },
  ),
};
