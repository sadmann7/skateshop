import { spawnSync } from "node:child_process";

const url = new URL(
  process.env.DATABASE_URL ??
    "postgres://postgres:postgres@localhost:5432/skateshop",
);
const isComposeDb =
  ["localhost", "127.0.0.1"].includes(url.hostname) &&
  (url.port || "5432") === "5432" &&
  url.username === "postgres" &&
  url.pathname === "/skateshop";

if (!isComposeDb) {
  console.log("DATABASE_URL points at another Postgres; skipping pnpm db:up.");
  process.exit(0);
}

const result = spawnSync("pnpm", ["db:up"], { stdio: "inherit" });
process.exit(result.status ?? 1);
