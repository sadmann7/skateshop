import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getWebhookHeaders,
  signWebhook,
  verifyWebhook,
} from "./webhook-signature.ts";

// The test vector from the Standard Webhooks spec.
const vector = {
  secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
  messageId: "msg_p5jXN8AQM9LWM0D4loKWxJek",
  timestamp: 1614265330,
  body: '{"test": 2432232314}',
  signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
};

const vectorTime = vector.timestamp * 1000;

function vectorHeaders(overrides: Record<string, string> = {}) {
  return new Headers({
    "webhook-id": vector.messageId,
    "webhook-timestamp": String(vector.timestamp),
    "webhook-signature": vector.signature,
    ...overrides,
  });
}

describe("signWebhook", () => {
  test("matches the spec's known vector", () => {
    assert.equal(signWebhook(vector.secret, vector), vector.signature);
  });

  test("puts the ID, timestamp and signature in the headers", () => {
    const headers = getWebhookHeaders(vector.secret, vector);
    assert.equal(headers["webhook-id"], vector.messageId);
    assert.equal(headers["webhook-timestamp"], "1614265330");
    assert.equal(headers["webhook-signature"], vector.signature);
  });
});

describe("verifyWebhook", () => {
  test("accepts the known vector", () => {
    assert.deepEqual(
      verifyWebhook(vector.secret, vectorHeaders(), vector.body, vectorTime),
      { ok: true },
    );
  });

  test("accepts any matching signature in a list, as during a secret rotation", () => {
    const headers = vectorHeaders({
      "webhook-signature": `v1,bm9wZQ== ${vector.signature}`,
    });
    assert.ok(
      verifyWebhook(vector.secret, headers, vector.body, vectorTime).ok,
    );
  });

  test("refuses a changed body, another secret or a missing header", () => {
    assert.deepEqual(
      verifyWebhook(
        vector.secret,
        vectorHeaders(),
        '{"test": 2432232315}',
        vectorTime,
      ),
      { ok: false, error: "bad-signature" },
    );
    assert.deepEqual(
      verifyWebhook(
        "whsec_bm90IHRoZSBzZWNyZXQ=",
        vectorHeaders(),
        vector.body,
        vectorTime,
      ),
      { ok: false, error: "bad-signature" },
    );
    const headers = vectorHeaders();
    headers.delete("webhook-signature");
    assert.deepEqual(
      verifyWebhook(vector.secret, headers, vector.body, vectorTime),
      { ok: false, error: "missing-headers" },
    );
  });

  test("refuses a timestamp more than five minutes off, so old deliveries can't be replayed", () => {
    for (const offset of [-301_000, 301_000]) {
      assert.deepEqual(
        verifyWebhook(
          vector.secret,
          vectorHeaders(),
          vector.body,
          vectorTime + offset,
        ),
        { ok: false, error: "stale" },
      );
    }
    assert.ok(
      verifyWebhook(
        vector.secret,
        vectorHeaders(),
        vector.body,
        vectorTime + 299_000,
      ).ok,
    );
  });
});
