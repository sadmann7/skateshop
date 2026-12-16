import { eq, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
  authenticateApiKey,
  createApiKey,
  hashApiKey,
  listApiKeys,
  maxActiveApiKeys,
  revokeApiKey,
} from "./api-keys.ts";
import { apiKeys, rateLimits, stores } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

let storeId: string;
let otherStoreId: string;

before(async () => {
  const [rayo, other] = await db
    .select({ id: stores.id })
    .from(stores)
    .orderBy(stores.slug)
    .limit(2);
  assert.ok(rayo && other);
  storeId = rayo.id;
  otherStoreId = other.id;
});

const roomy = {
  key: { limit: 100, windowSeconds: 60 },
  authFailure: { limit: 100, windowSeconds: 60 },
};

describe("createApiKey", () => {
  test("returns the key once and stores only its hash and hint", async () => {
    const created = await createApiKey(db, storeId, {
      name: "Shipping labels",
      scopes: ["orders:read", "orders:write", "orders:read"],
      createdBy: null,
    });
    assert.ok("key" in created);
    assert.match(created.key, /^sks_[\w-]{43}$/);

    const [row] = await db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.id, created.id));
    assert.ok(row);
    assert.equal(row.hash, hashApiKey(created.key));
    assert.notEqual(row.hash, created.key);
    assert.equal(row.hint, created.key.slice(0, 12));
    assert.deepEqual(row.scopes, ["orders:read", "orders:write"]);
  });

  test("refuses a key past the store's limit of active keys", async () => {
    const store = { id: otherStoreId };
    const ids = [];
    for (let index = 0; index < maxActiveApiKeys; index++) {
      const created = await createApiKey(db, store.id, {
        name: `Key ${index}`,
        scopes: ["products:read"],
        createdBy: null,
      });
      assert.ok("id" in created);
      ids.push(created.id);
    }
    const refused = await createApiKey(db, store.id, {
      name: "One too many",
      scopes: ["products:read"],
      createdBy: null,
    });
    assert.deepEqual(refused, { error: "limit" });

    assert.ok(ids[0]);
    await revokeApiKey(db, store.id, ids[0]);
    const afterRevoke = await createApiKey(db, store.id, {
      name: "Replacement",
      scopes: ["products:read"],
      createdBy: null,
    });
    assert.ok("key" in afterRevoke);
    await db
      .update(apiKeys)
      .set({ revokedAt: sql`now()` })
      .where(eq(apiKeys.storeId, store.id));
  });
});

describe("authenticateApiKey", () => {
  test("accepts a key for a scope it holds and records its use", async () => {
    const created = await createApiKey(db, storeId, {
      name: "Reader",
      scopes: ["products:read"],
      createdBy: null,
    });
    assert.ok("key" in created);

    const result = await authenticateApiKey(
      db,
      created.key,
      "products:read",
      "client-a",
      roomy,
    );
    assert.ok(result.ok);
    assert.equal(result.caller.storeId, storeId);
    const [row] = await db
      .select({ lastUsedAt: apiKeys.lastUsedAt })
      .from(apiKeys)
      .where(eq(apiKeys.id, created.id));
    assert.ok(row?.lastUsedAt);
  });

  test("refuses a read key on a write", async () => {
    const created = await createApiKey(db, storeId, {
      name: "Read only",
      scopes: ["products:read", "orders:read"],
      createdBy: null,
    });
    assert.ok("key" in created);

    for (const scope of ["products:write", "orders:write"] as const) {
      assert.deepEqual(
        await authenticateApiKey(db, created.key, scope, "client-b", roomy),
        { ok: false, error: "insufficient_scope" },
      );
    }
  });

  test("refuses a revoked key, and only its own store can revoke it", async () => {
    const created = await createApiKey(db, storeId, {
      name: "Soon revoked",
      scopes: ["orders:read"],
      createdBy: null,
    });
    assert.ok("key" in created);

    assert.equal(await revokeApiKey(db, otherStoreId, created.id), false);
    assert.ok(
      (await authenticateApiKey(db, created.key, "orders:read", "c", roomy)).ok,
    );

    assert.equal(await revokeApiKey(db, storeId, created.id), true);
    assert.equal(await revokeApiKey(db, storeId, created.id), false);
    assert.deepEqual(
      await authenticateApiKey(db, created.key, "orders:read", "c", roomy),
      { ok: false, error: "invalid_api_key" },
    );
    const listed = await listApiKeys(db, storeId);
    assert.ok(listed.find((key) => key.id === created.id)?.revokedAt);
  });

  test("refuses a key of an archived store", async () => {
    const created = await createApiKey(db, otherStoreId, {
      name: "Archived",
      scopes: ["orders:read"],
      createdBy: null,
    });
    assert.ok("key" in created);
    await db
      .update(stores)
      .set({ archivedAt: sql`now()` })
      .where(eq(stores.id, otherStoreId));
    try {
      assert.deepEqual(
        await authenticateApiKey(db, created.key, "orders:read", "d", roomy),
        { ok: false, error: "invalid_api_key" },
      );
    } finally {
      await db
        .update(stores)
        .set({ archivedAt: null })
        .where(eq(stores.id, otherStoreId));
    }
  });

  test("refuses missing and unknown keys", async () => {
    for (const key of [null, "", "sk_live_nope", "sks_unknown"]) {
      assert.deepEqual(
        await authenticateApiKey(db, key, "orders:read", "e", roomy),
        { ok: false, error: "invalid_api_key" },
      );
    }
  });

  test("limits requests per key, then answers with when to retry", async () => {
    const created = await createApiKey(db, storeId, {
      name: "Busy",
      scopes: ["orders:read"],
      createdBy: null,
    });
    assert.ok("key" in created);
    const limits = { ...roomy, key: { limit: 3, windowSeconds: 60 } };

    const results = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      results.push(
        await authenticateApiKey(db, created.key, "orders:read", "f", limits),
      );
    }
    assert.deepEqual(
      results.map((result) => result.ok),
      [true, true, true, false],
    );
    const limited = results[3];
    assert.ok(limited && !limited.ok && limited.error === "rate_limited");
    assert.ok(limited.retryAfterSeconds > 0);

    const other = await createApiKey(db, storeId, {
      name: "Quiet",
      scopes: ["orders:read"],
      createdBy: null,
    });
    assert.ok("key" in other);
    assert.ok(
      (await authenticateApiKey(db, other.key, "orders:read", "f", limits)).ok,
    );
  });

  test("limits wrong keys per client", async () => {
    const limits = { ...roomy, authFailure: { limit: 2, windowSeconds: 60 } };
    const results = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      results.push(
        await authenticateApiKey(db, "sks_guess", "orders:read", "g", limits),
      );
    }
    assert.deepEqual(
      results.map((result) => !result.ok && result.error),
      ["invalid_api_key", "invalid_api_key", "rate_limited"],
    );
    const [counter] = await db
      .select({ count: rateLimits.count })
      .from(rateLimits)
      .where(eq(rateLimits.key, "api-auth:g"));
    assert.equal(counter?.count, 3);
  });
});
