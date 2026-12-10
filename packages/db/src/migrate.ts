import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { getUnpooledDatabaseUrl } from "./database-url.ts";

const databaseUrl = getUnpooledDatabaseUrl();
const { hostname, port } = new URL(databaseUrl);
const db = drizzle(databaseUrl);

try {
  await migrate(db, {
    migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
    migrationsSchema: "skateshop",
  });
  console.log(`Migrations applied on ${hostname}:${port || "5432"}.`);
} finally {
  await db.$client.end();
}
