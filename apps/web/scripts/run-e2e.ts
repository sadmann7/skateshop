import { env as e2eEnv } from "@skateshop/env/e2e";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import net from "node:net";

const connectEvents = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "charge.refunded",
  "charge.refund.updated",
  "payout.created",
  "payout.updated",
  "payout.paid",
  "payout.failed",
  "balance.available",
];

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() =>
          reject(new Error("Could not allocate a free port.")),
        );
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

function getStripeCliWebhookSecret(apiKey: string): string | null {
  if (e2eEnv.E2E_DISABLE_STRIPE_CLI === "1") return null;
  try {
    const secret = execFileSync(
      "stripe",
      ["listen", "--events-from", "@accounts", "--print-secret"],
      {
        env: { ...process.env, STRIPE_API_KEY: apiKey },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim();
    return secret.startsWith("whsec_") ? secret : null;
  } catch {
    return null;
  }
}

function startStripeListener(
  port: number,
  apiKey: string,
): Promise<ChildProcess> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "stripe",
      [
        "listen",
        "--events-from",
        "@accounts",
        "--events",
        connectEvents.join(","),
        "--forward-to",
        `http://localhost:${port}/api/webhooks/stripe/connect`,
      ],
      {
        env: { ...process.env, STRIPE_API_KEY: apiKey },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Timed out waiting for Stripe CLI listener."));
    }, 20_000);

    function onOutput(chunk: Buffer) {
      if (chunk.toString("utf8").includes("Ready!")) {
        clearTimeout(timer);
        child.stdout.off("data", onOutput);
        child.stderr.off("data", onOutput);
        child.stdout.resume();
        child.stderr.resume();
        resolve(child);
      }
    }

    child.stdout.on("data", onOutput);
    child.stderr.on("data", onOutput);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Stripe CLI exited before ready (code ${code ?? 1}).`));
    });
  });
}

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL (for example from `taskdb create`) first.");
  process.exit(1);
}

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
if (!stripeSecretKey) {
  console.error("Set STRIPE_SECRET_KEY in apps/web/.env.local first.");
  process.exit(1);
}

const port = e2eEnv.E2E_PORT ?? (await getFreePort());

execFileSync("pnpm", ["-F", "@skateshop/db", "db:migrate"], {
  stdio: "inherit",
  env: process.env,
});

const cliWebhookSecret = getStripeCliWebhookSecret(stripeSecretKey);
let listener: ChildProcess | null = null;
let webhookMode: "cli" | "signed" = "signed";
let connectWebhookSecret =
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET || "whsec_e2e_local_fallback";

if (cliWebhookSecret) {
  listener = await startStripeListener(port, stripeSecretKey);
  webhookMode = "cli";
  connectWebhookSecret = cliWebhookSecret;
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  E2E_PORT: String(port),
  E2E_STRIPE_WEBHOOK_MODE: webhookMode,
  ROOT_DOMAIN: "localhost",
  STRIPE_CONNECT_WEBHOOK_SECRET: connectWebhookSecret,
};

let playwrightChild: ChildProcess | null = null;

function stopListener() {
  if (listener?.pid) {
    listener.kill("SIGTERM");
    listener = null;
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopListener();
    if (playwrightChild?.pid) {
      playwrightChild.kill(signal);
    } else {
      process.exit(1);
    }
  });
}

try {
  const result = spawn(
    "pnpm",
    ["exec", "playwright", "test", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env,
    },
  );
  playwrightChild = result;
  const exitCode = await new Promise<number>((resolve, reject) => {
    result.once("error", reject);
    result.once("exit", (code, exitSignal) =>
      resolve(code ?? (exitSignal ? 1 : 0)),
    );
  });
  process.exitCode = exitCode;
} finally {
  playwrightChild = null;
  stopListener();
}
