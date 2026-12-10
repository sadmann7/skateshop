import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createServerEnv } from "./server.ts";

const preview = {
  VERCEL_ENV: "preview",
  ROOT_DOMAIN: "skateshop.example",
  DATABASE_URL: "postgres://app@db.example.com:6432/app",
  CLERK_SECRET_KEY: "sk_test_clerk",
  STRIPE_SECRET_KEY: "sk_test_stripe",
  UPLOADTHING_TOKEN: "token",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_clerk",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_stripe",
};

const production = {
  ...preview,
  VERCEL_ENV: "production",
  DATABASE_URL_UNPOOLED: "postgres://app@db.example.com:5432/app",
  CLERK_WEBHOOK_SIGNING_SECRET: "whsec_clerk",
  STRIPE_WEBHOOK_SECRET: "whsec_platform",
  STRIPE_CONNECT_WEBHOOK_SECRET: "whsec_connect",
  RESEND_API_KEY: "re_key",
  EMAIL_FROM: "orders@skateshop.example",
  CRON_SECRET: "cron",
};

describe("createServerEnv", () => {
  test("requires nothing outside Vercel deployments and next dev", () => {
    assert.doesNotThrow(() => createServerEnv({}));
    assert.doesNotThrow(() => createServerEnv({ NODE_ENV: "production" }));
  });

  test("requires only DATABASE_URL in development", () => {
    assert.throws(
      () => createServerEnv({ NODE_ENV: "development" }),
      /- DATABASE_URL: is required in development\.\n?$/,
    );
    assert.doesNotThrow(() =>
      createServerEnv({
        VERCEL_ENV: "development",
        DATABASE_URL: preview.DATABASE_URL,
      }),
    );
  });

  test("accepts the variables previews have, without production's", () => {
    assert.doesNotThrow(() => createServerEnv(preview));
  });

  test("names each variable production is missing", () => {
    const env = createServerEnv(production);
    assert.equal("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY" in env, false);
    const missing = {
      ...production,
      STRIPE_WEBHOOK_SECRET: undefined,
      CRON_SECRET: undefined,
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: undefined,
    };
    assert.throws(
      () => createServerEnv(missing),
      (error: Error) =>
        error.message.includes(
          "- STRIPE_WEBHOOK_SECRET: is required in production.",
        ) &&
        error.message.includes("- CRON_SECRET: is required in production.") &&
        error.message.includes(
          "- NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: is required in production.",
        ) &&
        !error.message.includes("RESEND_API_KEY"),
    );
  });

  test("treats empty values as unset", () => {
    assert.throws(
      () => createServerEnv({ ...production, CRON_SECRET: "" }),
      /CRON_SECRET: is required in production/,
    );
  });

  test("checks the database URLs and the demo account ID", () => {
    assert.throws(
      () => createServerEnv({ DATABASE_URL: "mysql://db.example.com/app" }),
      /DATABASE_URL: must be a Postgres URL/,
    );
    assert.throws(
      () =>
        createServerEnv({ DATABASE_URL_UNPOOLED: "https://db.example.com" }),
      /DATABASE_URL_UNPOOLED: must be a Postgres URL/,
    );
    assert.throws(
      () => createServerEnv({ STRIPE_DEMO_ACCOUNT_ID: "cus_123" }),
      /STRIPE_DEMO_ACCOUNT_ID: must be a Stripe account ID/,
    );
    assert.doesNotThrow(() =>
      createServerEnv({ ...production, STRIPE_DEMO_ACCOUNT_ID: "acct_1 " }),
    );
  });

  test("leaves custom domains optional unless DOMAIN_PROVIDER picks one", () => {
    assert.equal(createServerEnv(production).DOMAIN_PROVIDER, undefined);
    assert.equal(
      createServerEnv({ DOMAIN_PROVIDER: " Cloudflare " }).DOMAIN_PROVIDER,
      "cloudflare",
    );
    assert.throws(
      () => createServerEnv({ DOMAIN_PROVIDER: "route53" }),
      /DOMAIN_PROVIDER/,
    );
    assert.throws(
      () =>
        createServerEnv({
          ...production,
          DOMAIN_PROVIDER: "cloudflare",
          CLOUDFLARE_API_TOKEN: "token",
        }),
      (error: Error) =>
        error.message.includes(
          "- CLOUDFLARE_ZONE_ID: is required when DOMAIN_PROVIDER is cloudflare.",
        ) && !error.message.includes("CLOUDFLARE_API_TOKEN"),
    );
    assert.doesNotThrow(() =>
      createServerEnv({
        ...production,
        DOMAIN_PROVIDER: "vercel",
        VERCEL_TOKEN: "token",
        VERCEL_PROJECT_ID: "prj_1",
      }),
    );
  });

  test("lets scripts skip the check", () => {
    assert.doesNotThrow(() =>
      createServerEnv({ VERCEL_ENV: "production", SKIP_ENV_VALIDATION: "1" }),
    );
  });
});
