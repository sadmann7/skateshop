import {
  createDb,
  createPool,
  type Database,
  type DatabasePool,
  type DatabasePoolConfig,
  getDatabaseUrl,
} from "@skateshop/db";
import { attachDatabasePool } from "@vercel/functions";

// Keeping min at 0 lets pg-pool close the last idle connection before Fluid compute suspends.
export const dbPoolConfig: DatabasePoolConfig = {
  min: 0,
  max: 10,
  idleTimeoutMillis: 5_000,
};

const globalForDb = globalThis as {
  db?: Database;
  dbPool?: DatabasePool;
};

export function createManagedPool(url: string): DatabasePool {
  const pool = createPool(url, dbPoolConfig);
  pool.on("error", (error) => {
    console.error("Database pool error", error);
  });
  attachDatabasePool(pool);
  return pool;
}

export function getDbPool(): DatabasePool {
  globalForDb.dbPool ??= createManagedPool(getDatabaseUrl());
  return globalForDb.dbPool;
}

export function getDb(): Database {
  globalForDb.db ??= createDb(getDbPool());
  return globalForDb.db;
}
