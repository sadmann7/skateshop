import { createEnv } from "@t3-oss/env-core";
import { vercel } from "@t3-oss/env-core/presets-zod";
import * as z from "zod";

import { createClientShape } from "./client-shape.ts";
import {
  type EnvTarget,
  getEnvTarget,
  requiredIn,
  throwInvalidEnv,
} from "./target.ts";

type RuntimeEnv = Record<string, string | undefined>;

const postgresUrl = z
  .string()
  .regex(/^postgres(ql)?:\/\//, "must be a Postgres URL.");

// Only the seed reads it, so deployments don't fail over its format.
const demoStripeAccountId = z
  .string()
  .regex(
    /^acct_[A-Za-z0-9]+$/,
    "must be a Stripe account ID starting with acct_.",
  );

const domainProviderCredentials = {
  vercel: ["VERCEL_TOKEN", "VERCEL_PROJECT_ID"],
  cloudflare: [
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ZONE_ID",
    "CLOUDFLARE_CNAME_TARGET",
  ],
} as const;

const domainProviderIds = Object.keys(domainProviderCredentials) as [
  keyof typeof domainProviderCredentials,
  ...(keyof typeof domainProviderCredentials)[],
];

function createServerShape(target: EnvTarget) {
  const string = z.string();
  return {
    ROOT_DOMAIN: requiredIn(target, ["production", "preview"], string),
    REDIRECT_STORE_PATHS: string.optional(),

    DATABASE_URL: requiredIn(
      target,
      ["production", "preview", "development"],
      postgresUrl,
    ),
    DATABASE_URL_UNPOOLED: requiredIn(target, ["production"], postgresUrl),
    SEED_OWNER_ID: string.optional(),
    STRIPE_DEMO_ACCOUNT_ID:
      target === "production" || target === "preview"
        ? string.optional()
        : demoStripeAccountId.optional(),

    CLERK_SECRET_KEY: requiredIn(target, ["production", "preview"], string),
    CLERK_WEBHOOK_SIGNING_SECRET: requiredIn(target, ["production"], string),

    STRIPE_SECRET_KEY: requiredIn(target, ["production", "preview"], string),
    STRIPE_WEBHOOK_SECRET: requiredIn(target, ["production"], string),
    STRIPE_CONNECT_WEBHOOK_SECRET: requiredIn(target, ["production"], string),

    UPLOADTHING_TOKEN: requiredIn(target, ["production", "preview"], string),

    RESEND_API_KEY: requiredIn(target, ["production"], string),
    EMAIL_FROM: requiredIn(target, ["production"], string),
    CRON_SECRET: requiredIn(target, ["production"], string),

    DOMAIN_PROVIDER: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.enum(domainProviderIds))
      .optional(),
    VERCEL_TOKEN: string.optional(),
    VERCEL_PROJECT_ID: string.optional(),
    VERCEL_TEAM_ID: string.optional(),
    CLOUDFLARE_API_TOKEN: string.optional(),
    CLOUDFLARE_ZONE_ID: string.optional(),
    CLOUDFLARE_CNAME_TARGET: string.optional(),
    RESERVED_DOMAIN_ZONES: string.optional(),
    EDGE_CONFIG: string.optional(),
  };
}

export const serverVariables = Object.keys(createServerShape("other"));

export function createServerEnv(runtimeEnv: RuntimeEnv = process.env) {
  const target = getEnvTarget(runtimeEnv);
  const deployed = target === "production" || target === "preview";
  const input = { ...runtimeEnv };
  const clientShape = createClientShape(target);

  return createEnv({
    server: createServerShape(target),
    shared: {
      NODE_ENV: z.enum(["development", "production", "test"]).optional(),
    },
    extends: [vercel()],
    runtimeEnv: input,
    emptyStringAsUndefined: true,
    skipValidation: Boolean(runtimeEnv.SKIP_ENV_VALIDATION),
    onValidationError: throwInvalidEnv,
    createFinalSchema: (shape, isServer) =>
      z
        .object({ ...shape, ...(isServer ? clientShape : {}) })
        .superRefine((value, context) => {
          const provider = value.DOMAIN_PROVIDER;
          if (!deployed || !provider) return;
          for (const name of domainProviderCredentials[provider]) {
            if (value[name]?.trim()) continue;
            context.addIssue({
              code: "custom",
              path: [name],
              message: `is required when DOMAIN_PROVIDER is ${provider}.`,
            });
          }
        })
        .transform(
          (value) =>
            Object.fromEntries(
              Object.entries(value).filter(([name]) => !(name in clientShape)),
            ) as z.output<z.ZodObject<typeof shape>>,
        ),
  });
}

/** Server environment variables, checked once on import. */
export const env = createServerEnv();

export type ServerEnv = ReturnType<typeof createServerEnv>;
