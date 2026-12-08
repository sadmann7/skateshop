import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  signSectionImageUpload,
  verifySectionImageUpload,
} from "./section-image-proof.ts";

process.env.UPLOADTHING_TOKEN ||= "test-signing-token";

describe("section image upload proof", () => {
  const url = "https://abc123.ufs.sh/f/file-key-1";
  const key = "file-key-1";

  test("verifies a proof signed for the same store, url and key", () => {
    const proof = signSectionImageUpload("store-a", url, key);
    assert.equal(verifySectionImageUpload("store-a", url, key, proof), true);
  });

  test("rejects a proof from another store or for another key or url", () => {
    const proof = signSectionImageUpload("store-b", url, key);
    assert.equal(verifySectionImageUpload("store-a", url, key, proof), false);
    assert.equal(
      verifySectionImageUpload("store-b", url, "other-key", proof),
      false,
    );
    assert.equal(
      verifySectionImageUpload(
        "store-b",
        "https://example.com/other.jpg",
        key,
        proof,
      ),
      false,
    );
    assert.equal(verifySectionImageUpload("store-b", url, key, ""), false);
    assert.equal(
      verifySectionImageUpload("store-b", url, key, undefined),
      false,
    );
  });
});
