import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { isPublicAddress, parseWebhookUrl } from "./webhook-url.ts";

describe("isPublicAddress", () => {
  test("refuses private, loopback, link-local and metadata addresses", () => {
    for (const address of [
      "10.1.2.3",
      "127.0.0.1",
      "169.254.169.254",
      "172.20.0.1",
      "192.168.1.1",
      "100.100.1.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "[::1]",
      "not-an-ip",
    ]) {
      assert.equal(isPublicAddress(address), false, address);
    }
  });

  test("accepts public addresses", () => {
    for (const address of ["93.184.216.34", "2606:2800:220:1::1"]) {
      assert.equal(isPublicAddress(address), true, address);
    }
  });
});

describe("parseWebhookUrl", () => {
  const production = { allowPrivate: false };

  test("accepts https URLs and drops the fragment", () => {
    assert.deepEqual(
      parseWebhookUrl(
        " https://hooks.example.com/skateshop?x=1#y ",
        production,
      ),
      { url: "https://hooks.example.com/skateshop?x=1" },
    );
  });

  test("refuses plain http, credentials and private hosts", () => {
    for (const url of [
      "http://hooks.example.com",
      "https://user:pass@hooks.example.com",
      "https://localhost:3000/hook",
      "https://127.0.0.1/hook",
      "https://169.254.169.254/latest",
      "https://[::1]/hook",
      "ftp://example.com",
      "hooks.example.com",
      "",
    ]) {
      assert.ok("error" in parseWebhookUrl(url, production), url);
    }
  });

  test("allows a local receiver over http in development", () => {
    assert.deepEqual(
      parseWebhookUrl("http://localhost:4000/hook", { allowPrivate: true }),
      { url: "http://localhost:4000/hook" },
    );
    assert.ok(
      "error" in
        parseWebhookUrl("http://hooks.example.com", { allowPrivate: true }),
    );
  });
});
