import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";

import type { Database } from "./index.ts";

import { consumeRateLimit, type RateLimit } from "./rate-limits.ts";
import { apiKeys, type ApiKeyScope, stores } from "./schema/index.ts";

export const apiKeyScopes: readonly ApiKeyScope[] = [
  "products:read",
  "products:write",
  "orders:read",
  "orders:write",
];

export const maxActiveApiKeys = 20;

export const apiKeyLimit: RateLimit = { limit: 120, windowSeconds: 60 };

export const apiAuthFailureLimit: RateLimit = {
  limit: 30,
  windowSeconds: 10 * 60,
};

const keyPrefix = "sks_";

/** Hashes an API key for lookup; keys are random, so a fast hash is enough. */
export function hashApiKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

/** Creates a key for a store, unless it already has the most active keys allowed. The key itself is returned only here. */
export async function createApiKey(
  db: Database,
  storeId: string,
  input: { name: string; scopes: ApiKeyScope[]; createdBy: string | null },
): Promise<{ error: "limit" } | { id: string; key: string }> {
  const key = `${keyPrefix}${randomBytes(32).toString("base64url")}`;
  return db.transaction(async (tx) => {
    await tx
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.id, storeId))
      .for("update");
    const [active] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(apiKeys)
      .where(and(eq(apiKeys.storeId, storeId), isNull(apiKeys.revokedAt)));
    if ((active?.count ?? 0) >= maxActiveApiKeys) {
      return { error: "limit" as const };
    }
    const [created] = await tx
      .insert(apiKeys)
      .values({
        storeId,
        name: input.name,
        hint: key.slice(0, keyPrefix.length + 8),
        hash: hashApiKey(key),
        scopes: [...new Set(input.scopes)],
        createdBy: input.createdBy,
      })
      .returning({ id: apiKeys.id });
    if (!created) throw new Error("Could not create an API key.");
    return { id: created.id, key };
  });
}

/** Lists a store's API keys, newest first, revoked ones included. */
export async function listApiKeys(db: Database, storeId: string) {
  return db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      hint: apiKeys.hint,
      scopes: apiKeys.scopes,
      lastUsedAt: apiKeys.lastUsedAt,
      revokedAt: apiKeys.revokedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.storeId, storeId))
    .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
}

/** Revokes one of a store's keys, and tells whether it was active. */
export async function revokeApiKey(
  db: Database,
  storeId: string,
  keyId: string,
) {
  const [revoked] = await db
    .update(apiKeys)
    .set({ revokedAt: sql`now()` })
    .where(
      and(
        eq(apiKeys.id, keyId),
        eq(apiKeys.storeId, storeId),
        isNull(apiKeys.revokedAt),
      ),
    )
    .returning({ id: apiKeys.id });
  return Boolean(revoked);
}

export interface ApiCaller {
  keyId: string;
  storeId: string;
  scopes: ApiKeyScope[];
  /** The user the key acts as on order timelines: whoever created it, or the store's owner. */
  actorId: string;
}

export type ApiAuthResult =
  | { ok: true; caller: ApiCaller }
  | { ok: false; error: "invalid_api_key" | "insufficient_scope" }
  | { ok: false; error: "rate_limited"; retryAfterSeconds: number };

/** Checks a bearer key against a scope, counting the request against the key's limit, or against the client's limit when the key is missing or wrong. */
export async function authenticateApiKey(
  db: Database,
  key: string | null,
  scope: ApiKeyScope,
  clientId: string,
  limits: { key: RateLimit; authFailure: RateLimit } = {
    key: apiKeyLimit,
    authFailure: apiAuthFailureLimit,
  },
): Promise<ApiAuthResult> {
  const [row] = key?.startsWith(keyPrefix)
    ? await db
        .select({
          keyId: apiKeys.id,
          storeId: apiKeys.storeId,
          scopes: apiKeys.scopes,
          actorId: sql<string>`coalesce(${apiKeys.createdBy}, ${stores.ownerId})`,
        })
        .from(apiKeys)
        .innerJoin(stores, eq(stores.id, apiKeys.storeId))
        .where(
          and(
            eq(apiKeys.hash, hashApiKey(key)),
            isNull(apiKeys.revokedAt),
            isNull(stores.archivedAt),
          ),
        )
    : [];

  if (!row) {
    const failure = await consumeRateLimit(
      db,
      `api-auth:${clientId}`,
      limits.authFailure,
    );
    return failure.isAllowed
      ? { ok: false, error: "invalid_api_key" }
      : {
          ok: false,
          error: "rate_limited",
          retryAfterSeconds: failure.retryAfterSeconds,
        };
  }

  const usage = await consumeRateLimit(db, `api:${row.keyId}`, limits.key);
  if (!usage.isAllowed) {
    return {
      ok: false,
      error: "rate_limited",
      retryAfterSeconds: usage.retryAfterSeconds,
    };
  }
  if (!row.scopes.includes(scope)) {
    return { ok: false, error: "insufficient_scope" };
  }

  await db
    .update(apiKeys)
    .set({ lastUsedAt: sql`now()` })
    .where(
      and(
        eq(apiKeys.id, row.keyId),
        or(
          isNull(apiKeys.lastUsedAt),
          lt(apiKeys.lastUsedAt, sql`now() - interval '1 minute'`),
        ),
      ),
    );
  return { ok: true, caller: row };
}
