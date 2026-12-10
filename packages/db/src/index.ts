import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

import * as schema from "./schema/index.ts";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
export type DatabasePool = Pool;
export type DatabasePoolConfig = Omit<PoolConfig, "connectionString">;

export function createPool(url: string, config?: DatabasePoolConfig) {
  return new Pool({ connectionString: url, ...config });
}

export function createDb(source: string | DatabasePool) {
  const client = typeof source === "string" ? createPool(source) : source;
  return drizzle({ client, schema, casing: "snake_case" });
}

export { getDatabaseUrl } from "./database-url.ts";
export { schema };
