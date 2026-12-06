import { createDb, type Database, getDatabaseUrl } from "@skateshop/db";

const globalForDb = globalThis as { db?: Database };

export function getDb(): Database {
  globalForDb.db ??= createDb(getDatabaseUrl());
  return globalForDb.db;
}
