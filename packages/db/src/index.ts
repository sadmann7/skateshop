import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { drizzle } from "drizzle-orm/node-postgres";

import * as schema from "./schema/index.ts";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export function createDb(url: string) {
  return drizzle(url, { schema, casing: "snake_case" });
}

export { getDatabaseUrl } from "./env.ts";
export { schema };
