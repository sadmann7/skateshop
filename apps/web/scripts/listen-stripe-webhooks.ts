import { type ChildProcess, spawn } from "node:child_process";

const apiKey = process.env.STRIPE_SECRET_KEY;
if (!apiKey) {
  console.error("Set STRIPE_SECRET_KEY in apps/web/.env.local first.");
  process.exit(1);
}

const port = process.env.PORT || "3000";

const accountEvents = [
  "v2.core.account.created",
  "v2.core.account.updated",
  "v2.core.account.closed",
  "v2.core.account[configuration.merchant].updated",
  "v2.core.account[configuration.merchant].capability_status_updated",
  "v2.core.account[requirements].updated",
];

const checkoutEvents = [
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

// The Stripe CLI won't forward thin and snapshot events from one listener.
const listeners = [
  { from: "@self", events: accountEvents, path: "/api/webhooks/stripe" },
  {
    from: "@accounts",
    events: checkoutEvents,
    path: "/api/webhooks/stripe/connect",
  },
].map(({ from, events, path }) =>
  spawn(
    "stripe",
    [
      "listen",
      "--events-from",
      from,
      "--events",
      events.join(","),
      "--forward-to",
      `http://localhost:${port}${path}`,
    ],
    { stdio: "inherit", env: { ...process.env, STRIPE_API_KEY: apiKey } },
  ),
);

function stopAll(listener: ChildProcess) {
  for (const other of listeners) {
    if (other !== listener && other.pid) other.kill();
  }
}

for (const listener of listeners) {
  listener.on("exit", (code) => {
    stopAll(listener);
    process.exitCode ||= code ?? 1;
  });
  listener.on("error", (error) => {
    console.error(
      "Couldn't start the Stripe CLI. Install it from https://docs.stripe.com/stripe-cli.",
      error.message,
    );
    stopAll(listener);
    process.exitCode = 1;
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    for (const listener of listeners) if (listener.pid) listener.kill(signal);
  });
}
