import type { AddressInfo } from "node:net";

import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, describe, test } from "node:test";

import {
  BlockedAddressError,
  maxResponseBytes,
  postWebhook,
} from "./webhook-request.ts";

let server: Server;
let port: number;
const received: { body: string; signature: string | undefined }[] = [];

before(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk: Buffer) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      received.push({
        body,
        signature: request.headers["webhook-signature"] as string | undefined,
      });
      if (request.url === "/redirect") {
        response.writeHead(302, { location: "/elsewhere" }).end();
      } else if (request.url === "/large") {
        response.end("x".repeat(maxResponseBytes * 4));
      } else {
        response.end("ok");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

after(() => {
  server.close();
});

const open = { allowPrivate: true, timeoutMs: 2000 };
const guarded = { allowPrivate: false, timeoutMs: 2000 };

describe("postWebhook", () => {
  test("posts the signed body and reads the response", async () => {
    const response = await postWebhook(
      new URL(`http://127.0.0.1:${port}/hooks`),
      { "content-type": "application/json", "webhook-signature": "v1,abc" },
      '{"type":"ping"}',
      open,
    );
    assert.deepEqual(response, { statusCode: 200, body: "ok" });
    assert.deepEqual(received.at(-1), {
      body: '{"type":"ping"}',
      signature: "v1,abc",
    });
  });

  test("doesn't follow redirects and keeps only the start of a long response", async () => {
    const redirect = await postWebhook(
      new URL(`http://127.0.0.1:${port}/redirect`),
      {},
      "{}",
      open,
    );
    assert.equal(redirect.statusCode, 302);
    assert.equal(received.at(-1)?.body, "{}");

    const large = await postWebhook(
      new URL(`http://127.0.0.1:${port}/large`),
      {},
      "{}",
      open,
    );
    assert.equal(large.body.length, maxResponseBytes);
  });

  test("refuses private addresses, whether written out or behind a hostname", async () => {
    const count = received.length;
    for (const url of [
      `http://127.0.0.1:${port}/hooks`,
      `http://localhost:${port}/hooks`,
      `http://[::1]:${port}/hooks`,
    ]) {
      await assert.rejects(
        postWebhook(new URL(url), {}, "{}", guarded),
        BlockedAddressError,
        url,
      );
    }
    assert.equal(received.length, count);
  });
});
