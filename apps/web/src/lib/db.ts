import { createDb, type Database } from "@skateshop/db";
import { io } from "next/cache";

import { getDbPool } from "@/lib/db-pool";

const globalForDb = globalThis as { db?: Database };

// attachDatabasePool reads Date.now() on every connect, which a prerender rejects.
export async function getDb(): Promise<Database> {
  await io();
  globalForDb.db ??= createDb(getDbPool());
  return globalForDb.db;
}
