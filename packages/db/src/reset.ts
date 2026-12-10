import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { getUnpooledDatabaseUrl } from "./database-url.ts";
import { createDb } from "./index.ts";
import { isLocalDatabaseUrl } from "./local-database.ts";
import { runSeed } from "./seed.ts";

const url = getUnpooledDatabaseUrl();
if (!isLocalDatabaseUrl(url)) {
  throw new Error(
    "db:reset drops the whole skateshop schema, so it only runs against a local database.",
  );
}

const db = createDb(url);
try {
  await db.execute(sql`drop schema if exists skateshop cascade`);
  console.log("Dropped the skateshop schema.");
  await migrate(db, {
    migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
    migrationsSchema: "skateshop",
  });
  console.log("Migrations applied.\n");
  await runSeed(db);
} finally {
  await db.$client.end();
}
