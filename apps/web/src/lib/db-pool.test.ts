import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createManagedPool } from "./db-pool.ts";

describe("createManagedPool", () => {
  test("configures a Fluid-safe pg pool and attaches Vercel's lifecycle hook", async () => {
    const pool = createManagedPool("postgres://localhost:5432/skateshop");
    try {
      assert.equal(pool.options.min, 0);
      assert.equal(pool.options.max, 5);
      assert.equal(pool.options.connectionTimeoutMillis, 5_000);
      assert.equal(pool.options.idleTimeoutMillis, 5_000);
      assert.ok(pool.listenerCount("release") >= 1);
      assert.ok(pool.listenerCount("error") >= 1);
    } finally {
      await pool.end();
    }
  });
});
