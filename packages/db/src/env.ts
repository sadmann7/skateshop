import * as z from "zod";

const postgresUrl = (name: string) =>
  z
    .string({ error: `${name} is not set.` })
    .regex(/^postgres(ql)?:\/\//, `${name} must be a Postgres URL.`);

const databaseUrl = postgresUrl("DATABASE_URL");
const unpooledDatabaseUrl = postgresUrl("DATABASE_URL_UNPOOLED");

export function getDatabaseUrl() {
  return databaseUrl.parse(process.env.DATABASE_URL);
}

export function getUnpooledDatabaseUrl() {
  if (!process.env.DATABASE_URL_UNPOOLED) return getDatabaseUrl();
  return unpooledDatabaseUrl.parse(process.env.DATABASE_URL_UNPOOLED);
}

const demoStripeAccountId = z
  .string()
  .regex(
    /^acct_[A-Za-z0-9]+$/,
    "STRIPE_DEMO_ACCOUNT_ID must be a Stripe account ID starting with acct_.",
  )
  .optional();

export function getDemoStripeAccountId() {
  return demoStripeAccountId.parse(
    process.env.STRIPE_DEMO_ACCOUNT_ID || undefined,
  );
}
