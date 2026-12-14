import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  editProductHandle,
  getStoreUrlPreview,
  type ProductHandle,
  renameProductHandle,
} from "./product-handle.ts";

describe("product handle", () => {
  test("follows the name until the owner edits it", () => {
    let handle: ProductHandle = { value: "", isEdited: false };
    for (const name of ["C", "Classic", 'Classic popsicle deck 8.25"']) {
      handle = renameProductHandle(handle, name, "en");
    }
    assert.deepEqual(handle, {
      value: "classic-popsicle-deck-8-25",
      isEdited: false,
    });

    handle = editProductHandle("Classic-Deck", "en");
    handle = renameProductHandle(handle, "Street wheels 52mm", "en");
    assert.deepEqual(handle, { value: "classic-deck", isEdited: true });
  });

  test("keeps an existing product's handle when it's renamed", () => {
    const handle = { value: "classic-deck", isEdited: true };
    assert.equal(renameProductHandle(handle, "Cruiser deck", "en"), handle);
  });

  test("drops accents and punctuation", () => {
    const handle = renameProductHandle(
      { value: "", isEdited: false },
      "  Tabla clásica — 8.0  ",
      "es",
    );
    assert.equal(handle.value, "tabla-clasica-8-0");
  });

  test("keeps the letters of a name in another script", () => {
    const handle = renameProductHandle(
      { value: "", isEdited: false },
      "لوح البرق 8.25",
      "ar",
    );
    assert.equal(handle.value, "لوح-البرق-8-25");
  });
});

describe("store URL preview", () => {
  test("drops the protocol from a subdomain URL", () => {
    assert.equal(
      getStoreUrlPreview("https://kickflip.skateshop.dev", "skateshop.dev"),
      "kickflip.skateshop.dev",
    );
  });

  test("prefixes a path URL with the host", () => {
    assert.equal(
      getStoreUrlPreview("/s/kickflip", "preview.vercel.app"),
      "preview.vercel.app/s/kickflip",
    );
  });
});
