import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getIsPublicImageUrl } from "./import-images.ts";

describe("getIsPublicImageUrl", () => {
  test("accepts only https links to public host names", () => {
    assert.equal(getIsPublicImageUrl("https://cdn.shopify.com/a.jpg"), true);
    for (const url of [
      "http://cdn.shopify.com/a.jpg",
      "https://169.254.169.254/latest",
      "https://10.0.0.1/a.png",
      "https://[::1]/a.png",
      "https://localhost/a.png",
      "https://printer.local/a.png",
      "https://intranet/a.png",
      "https://user:pass@cdn.shopify.com/a.jpg",
      "not a link",
    ]) {
      assert.equal(getIsPublicImageUrl(url), false, url);
    }
  });
});
