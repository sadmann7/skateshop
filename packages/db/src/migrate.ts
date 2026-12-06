import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { getUnpooledDatabaseUrl } from "./env.ts";

const db = drizzle(getUnpooledDatabaseUrl());

try {
  await migrate(db, {
    migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
    migrationsSchema: "skateshop",
  });
  console.log("Migrations applied.");
} finally {
  await db.$client.end();
}
