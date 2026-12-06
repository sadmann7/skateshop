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
