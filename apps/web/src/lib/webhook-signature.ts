import { createHmac, timingSafeEqual } from "node:crypto";

const secretPrefix = "whsec_";

export const signatureToleranceSeconds = 5 * 60;

function getSecretKey(secret: string) {
  return Buffer.from(
    secret.startsWith(secretPrefix)
      ? secret.slice(secretPrefix.length)
      : secret,
    "base64",
  );
}

export interface SignedMessage {
  messageId: string;
  timestamp: number;
  body: string;
}

// Follows the Standard Webhooks spec, so receivers can use its libraries.
export function signWebhook(secret: string, message: SignedMessage) {
  const signature = createHmac("sha256", getSecretKey(secret))
    .update(`${message.messageId}.${message.timestamp}.${message.body}`)
    .digest("base64");
  return `v1,${signature}`;
}

export function getWebhookHeaders(secret: string, message: SignedMessage) {
  return {
    "content-type": "application/json",
    "user-agent": "skateshop-webhooks/1",
    "webhook-id": message.messageId,
    "webhook-timestamp": String(message.timestamp),
    "webhook-signature": signWebhook(secret, message),
  };
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; error: "missing-headers" | "stale" | "bad-signature" };

export function verifyWebhook(
  secret: string,
  headers: Headers,
  body: string,
  now = Date.now(),
): VerifyResult {
  const messageId = headers.get("webhook-id");
  const timestamp = Number(headers.get("webhook-timestamp"));
  const signatures = headers.get("webhook-signature");
  if (!messageId || !signatures || !Number.isInteger(timestamp)) {
    return { ok: false, error: "missing-headers" };
  }
  if (Math.abs(now / 1000 - timestamp) > signatureToleranceSeconds) {
    return { ok: false, error: "stale" };
  }

  const expected = Buffer.from(
    signWebhook(secret, { messageId, timestamp, body }).slice(3),
    "base64",
  );
  const isMatch = signatures.split(" ").some((entry) => {
    const [version, signature] = entry.split(",");
    if (version !== "v1" || !signature) return false;
    const actual = Buffer.from(signature, "base64");
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  });
  return isMatch ? { ok: true } : { ok: false, error: "bad-signature" };
}
