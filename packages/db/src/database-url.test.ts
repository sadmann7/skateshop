import { createServerEnv } from "@skateshop/env/server";
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getDatabaseUrl, getUnpooledDatabaseUrl } from "./database-url.ts";

const pooled = "postgres://app@db.example.com:6432/app";
const direct = "postgres://app@db.example.com:5432/app";

describe("getUnpooledDatabaseUrl", () => {
  test("prefers DATABASE_URL_UNPOOLED", () => {
    const env = createServerEnv({
      DATABASE_URL: pooled,
      DATABASE_URL_UNPOOLED: direct,
    });
    assert.equal(getUnpooledDatabaseUrl(env), direct);
  });

  test("falls back to DATABASE_URL when unset or empty", () => {
    assert.equal(
      getUnpooledDatabaseUrl(createServerEnv({ DATABASE_URL: direct })),
      direct,
    );
    assert.equal(
      getUnpooledDatabaseUrl(
        createServerEnv({ DATABASE_URL: direct, DATABASE_URL_UNPOOLED: "" }),
      ),
      direct,
    );
  });

  test("names the variable when neither is set", () => {
    assert.throws(
      () => getDatabaseUrl(createServerEnv({})),
      /DATABASE_URL is not set/,
    );
  });
});
