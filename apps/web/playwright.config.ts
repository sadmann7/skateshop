import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";

const envPath = path.join(import.meta.dirname, ".env.local");
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const port = Number(process.env.E2E_PORT ?? "3100");
const baseUrl = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: {
    timeout: 15_000,
  },
  reporter: "list",
  use: {
    baseURL: baseUrl,
    trace: "retain-on-failure",
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `pnpm next dev --port ${port}`,
    url: `${baseUrl}/robots.txt`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      PORT: String(port),
      ROOT_DOMAIN: "localhost",
    },
  },
});
