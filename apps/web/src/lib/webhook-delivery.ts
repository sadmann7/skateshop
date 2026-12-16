import {
  claimDueWebhookDeliveries,
  type ClaimedDelivery,
  type DeliveryAttempt,
  recordWebhookAttempt,
} from "@skateshop/db/webhooks";
import { after } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { getDb } from "@/lib/db";
import { getWebhookHeaders } from "@/lib/webhook-signature";
import { isPublicAddress } from "@/lib/webhook-url";

const timeoutMs = 10_000;
const maxResponseBytes = 1024;

export function isPrivateWebhookUrlAllowed() {
  return process.env.NODE_ENV !== "production";
}

async function getBlockedReason(url: string) {
  if (isPrivateWebhookUrlAllowed()) return null;
  const hostname = new URL(url).hostname.replace(/^\[(.*)\]$/, "$1");
  const addresses = isIP(hostname)
    ? [hostname]
    : (await lookup(hostname, { all: true })).map((entry) => entry.address);
  return addresses.length > 0 && addresses.every(isPublicAddress)
    ? null
    : "The URL leads to a private network address.";
}

async function readStart(response: Response) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < maxResponseBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder()
    .decode(Buffer.concat(chunks).subarray(0, maxResponseBytes))
    .trim();
}

export async function sendWebhook(
  delivery: ClaimedDelivery,
): Promise<DeliveryAttempt> {
  const startedAt = performance.now();
  const failed = (error: string): DeliveryAttempt => ({
    isSuccess: false,
    statusCode: null,
    error,
    responseBody: null,
    durationMs: performance.now() - startedAt,
  });

  try {
    const blocked = await getBlockedReason(delivery.url);
    if (blocked) return failed(blocked);

    const response = await fetch(delivery.url, {
      method: "POST",
      headers: getWebhookHeaders(delivery.secret, delivery),
      body: delivery.body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const responseBody = await readStart(response).catch(() => null);
    const isRedirect = response.status >= 300 && response.status < 400;
    return {
      isSuccess: response.status >= 200 && response.status < 300,
      statusCode: response.status,
      error: isRedirect ? "Redirects aren't followed." : null,
      responseBody,
      durationMs: performance.now() - startedAt,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return failed(`No response within ${timeoutMs / 1000} seconds.`);
    }
    const cause = error instanceof Error ? (error.cause ?? error) : error;
    return failed(
      cause instanceof Error ? cause.message : "The request couldn't be sent.",
    );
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
