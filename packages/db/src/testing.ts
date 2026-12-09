import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import * as schema from "./schema/index.ts";
import { seed } from "./seed.ts";

export async function createTestDb() {
  const client = new PGlite({ extensions: { btree_gist, pg_trgm } });
  const db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(db, {
    migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
    migrationsSchema: "skateshop",
  });
  await seed(db, "user_test", { isMinimal: true });
  return { client, db };
}
