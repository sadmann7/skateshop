import { env, type ServerEnv } from "@skateshop/env/server";

type DatabaseEnv = Pick<ServerEnv, "DATABASE_URL" | "DATABASE_URL_UNPOOLED">;

export function getDatabaseUrl(source: DatabaseEnv = env) {
  if (!source.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
  return source.DATABASE_URL;
}

export function getUnpooledDatabaseUrl(source: DatabaseEnv = env) {
  return source.DATABASE_URL_UNPOOLED ?? getDatabaseUrl(source);
}
