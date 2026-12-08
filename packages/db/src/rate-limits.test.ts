import { eq, sql } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { consumeRateLimit, refundRateLimit } from "./rate-limits.ts";
import { rateLimits } from "./schema/index.ts";
import { createTestDb } from "./testing.ts";

const { client, db } = await createTestDb();

after(async () => {
  await client.close();
});

const limit = { limit: 2, windowSeconds: 60 };

describe("consumeRateLimit", () => {
  test("allows attempts up to the limit, then refuses until the window resets", async () => {
    const results = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      results.push(await consumeRateLimit(db, "checkout:a", limit));
    }
    assert.deepEqual(
      results.map((result) => result.isAllowed),
      [true, true, false],
    );
    assert.ok(results[2]!.retryAfterSeconds > 0);
    assert.ok(results[2]!.retryAfterSeconds <= 60);

    await db
      .update(rateLimits)
      .set({ resetAt: sql`now() - interval '1 second'` })
      .where(eq(rateLimits.key, "checkout:a"));
    assert.equal(
      (await consumeRateLimit(db, "checkout:a", limit)).isAllowed,
      true,
    );
  });

  test("counts each key on its own", async () => {
    await consumeRateLimit(db, "checkout:b", limit);
    await consumeRateLimit(db, "checkout:b", limit);
    assert.equal(
      (await consumeRateLimit(db, "checkout:c", limit)).isAllowed,
      true,
    );
  });

  test("counts attempts that arrive at the same time", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        consumeRateLimit(db, "checkout:d", limit),
      ),
    );
    assert.equal(results.filter((result) => result.isAllowed).length, 2);
  });

  test("drops counters that reset more than a day ago", async () => {
    await db.insert(rateLimits).values({
      key: "checkout:stale",
      count: 9,
      resetAt: sql`now() - interval '2 days'`,
    });
    await consumeRateLimit(db, "checkout:e", limit);
    const stale = await db
      .select()
      .from(rateLimits)
      .where(eq(rateLimits.key, "checkout:stale"));
    assert.equal(stale.length, 0);
  });

  test("gives back an attempt that didn't count", async () => {
    await consumeRateLimit(db, "store-create:f", limit);
    await consumeRateLimit(db, "store-create:f", limit);
    await refundRateLimit(db, "store-create:f");
    assert.equal(
      (await consumeRateLimit(db, "store-create:f", limit)).isAllowed,
      true,
    );
    assert.equal(
      (await consumeRateLimit(db, "store-create:f", limit)).isAllowed,
      false,
    );
  });
});
