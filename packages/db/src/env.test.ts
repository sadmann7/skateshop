import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { getUnpooledDatabaseUrl } from "./env.ts";

const pooled = "postgres://app@db.example.com:6432/app";
const direct = "postgres://app@db.example.com:5432/app";
const original = { ...process.env };

afterEach(() => {
  process.env.DATABASE_URL = original.DATABASE_URL;
  process.env.DATABASE_URL_UNPOOLED = original.DATABASE_URL_UNPOOLED;
  if (original.DATABASE_URL === undefined) delete process.env.DATABASE_URL;
  if (original.DATABASE_URL_UNPOOLED === undefined) {
    delete process.env.DATABASE_URL_UNPOOLED;
  }
});

describe("getUnpooledDatabaseUrl", () => {
  test("prefers DATABASE_URL_UNPOOLED", () => {
    process.env.DATABASE_URL = pooled;
    process.env.DATABASE_URL_UNPOOLED = direct;
    assert.equal(getUnpooledDatabaseUrl(), direct);
  });

  test("falls back to DATABASE_URL when unset or empty", () => {
    process.env.DATABASE_URL = direct;
    delete process.env.DATABASE_URL_UNPOOLED;
    assert.equal(getUnpooledDatabaseUrl(), direct);
    process.env.DATABASE_URL_UNPOOLED = "";
    assert.equal(getUnpooledDatabaseUrl(), direct);
  });

  test("rejects a DATABASE_URL_UNPOOLED that isn't a Postgres URL", () => {
    process.env.DATABASE_URL = direct;
    process.env.DATABASE_URL_UNPOOLED = "mysql://db.example.com/app";
    assert.throws(getUnpooledDatabaseUrl, /DATABASE_URL_UNPOOLED must be/);
  });
});
