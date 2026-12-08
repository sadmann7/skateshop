import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatSocialUrlInput,
  normalizeSocialUrl,
  sanitizeStoreUrl,
} from "./store-links.ts";

describe("sanitizeStoreUrl", () => {
  test("allows internal relative paths", () => {
    assert.deepEqual(sanitizeStoreUrl("/"), { kind: "path", href: "/" });
    assert.deepEqual(sanitizeStoreUrl("/pages/shipping"), {
      kind: "path",
      href: "/pages/shipping",
    });
    assert.deepEqual(sanitizeStoreUrl("/collections/decks?sort=newest#top"), {
      kind: "path",
      href: "/collections/decks?sort=newest#top",
    });
  });

  test("allows https external URLs", () => {
    assert.deepEqual(sanitizeStoreUrl("https://instagram.com/kickflipsupply"), {
      kind: "url",
      href: "https://instagram.com/kickflipsupply",
    });
    assert.deepEqual(sanitizeStoreUrl("  https://example.com/help?a=1  "), {
      kind: "url",
      href: "https://example.com/help?a=1",
    });
  });

  test("rejects protocol-relative, insecure, script and malformed URLs", () => {
    for (const bad of [
      "",
      "   ",
      "//evil.com",
      "/\\evil.com",
      "http://example.com",
      "https://user:pass@evil.com/login",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "mailto:owner@example.com",
      "tel:+15551234567",
      "pages/shipping",
      "/pages/\nshipping",
    ]) {
      assert.equal(sanitizeStoreUrl(bad), null, `expected reject: ${bad}`);
    }
  });
});

describe("normalizeSocialUrl", () => {
  test("accepts empty, bare hostnames and https URLs", () => {
    assert.equal(normalizeSocialUrl(""), "");
    assert.equal(normalizeSocialUrl("   "), "");
    assert.equal(
      normalizeSocialUrl("instagram.com/kickflipsupply"),
      "https://instagram.com/kickflipsupply",
    );
    assert.equal(
      normalizeSocialUrl("https://youtube.com/@kickflipsupply"),
      "https://youtube.com/@kickflipsupply",
    );
    assert.equal(
      formatSocialUrlInput("https://instagram.com/kickflipsupply"),
      "instagram.com/kickflipsupply",
    );
  });

  test("rejects non-https schemes and internal paths", () => {
    for (const bad of [
      "http://instagram.com/kickflipsupply",
      "javascript:alert(1)",
      "data:text/html,hi",
      "/pages/about",
      "//instagram.com/kickflipsupply",
      "not a url",
    ]) {
      assert.equal(normalizeSocialUrl(bad), null, `expected reject: ${bad}`);
    }
  });
});
