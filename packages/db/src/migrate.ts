import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { getDatabaseUrl } from "./env.ts";

const db = drizzle(getDatabaseUrl());

try {
  await migrate(db, {
    migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
    migrationsSchema: "skateshop",
  });
  console.log("Migrations applied.");
} finally {
  await db.$client.end();
}
