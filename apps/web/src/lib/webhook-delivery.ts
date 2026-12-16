import {
  claimDueWebhookDeliveries,
  type ClaimedDelivery,
  type DeliveryAttempt,
  recordWebhookAttempt,
} from "@skateshop/db/webhooks";
import { after } from "next/server";

import { getDb } from "@/lib/db";
import { postWebhook } from "@/lib/webhook-request";
import { getWebhookHeaders } from "@/lib/webhook-signature";

const timeoutMs = 10_000;

export function isPrivateWebhookUrlAllowed() {
  return process.env.NODE_ENV !== "production";
}

export async function sendWebhook(
  delivery: ClaimedDelivery,
): Promise<DeliveryAttempt> {
  const startedAt = performance.now();
  try {
    const response = await postWebhook(
      new URL(delivery.url),
      getWebhookHeaders(delivery.secret, delivery),
      delivery.body,
      { allowPrivate: isPrivateWebhookUrlAllowed(), timeoutMs },
    );
    const isRedirect = response.statusCode >= 300 && response.statusCode < 400;
    return {
      isSuccess: response.statusCode >= 200 && response.statusCode < 300,
      statusCode: response.statusCode,
      error: isRedirect ? "Redirects aren't followed." : null,
      responseBody: response.body,
      durationMs: performance.now() - startedAt,
    };
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    return {
      isSuccess: false,
      statusCode: null,
      error: isTimeout
        ? `No response within ${timeoutMs / 1000} seconds.`
        : error instanceof Error
          ? error.message
          : "The request couldn't be sent.",
      responseBody: null,
      durationMs: performance.now() - startedAt,
    };
  }
}

export async function deliverDueWebhooks(
  options: { deliveryIds?: string[]; limit?: number } = {},
) {
  const db = await getDb();
  const claimed = await claimDueWebhookDeliveries(db, options);
  const statuses = await Promise.all(
    claimed.map(async (delivery) =>
      recordWebhookAttempt(db, delivery.id, await sendWebhook(delivery)),
    ),
  );
  return {
    attempted: claimed.length,
    succeeded: statuses.filter((status) => status === "succeeded").length,
  };
}

// Retries wait in the database, so any request that queues an event also sends whatever else is due.
export function scheduleWebhookDelivery() {
  after(() =>
    deliverDueWebhooks().catch((error: unknown) => {
      console.error("Could not deliver webhooks", error);
    }),
  );
}
