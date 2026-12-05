import * as z from "zod";

const databaseUrl = z
  .string({ error: "DATABASE_URL is not set." })
  .regex(/^postgres(ql)?:\/\//, "DATABASE_URL must be a Postgres URL.");

export function getDatabaseUrl() {
  return databaseUrl.parse(process.env.DATABASE_URL);
}
