import { defineConfig } from "drizzle-kit";
import { existsSync } from "node:fs";

const envFile = "../../apps/web/.env.local";
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  schemaFilter: ["skateshop"],
  migrations: { schema: "skateshop" },
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "",
  },
});
