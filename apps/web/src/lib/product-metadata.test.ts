import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getProductMetadata,
  getProductSearchDescription,
  getProductSearchTitle,
} from "./product-metadata.ts";

const options = {
  storeName: "Kickflip Supply",
  ogImageUrl: "https://kickflip.example.com/meta/product/classic-deck/og",
  alternates: { canonical: "https://kickflip.example.com/classic-deck" },
};

const deck = {
  name: "Classic Deck",
  description: "Seven-ply maple with a medium concave.",
  seoTitle: null,
  seoDescription: null,
};

describe("getProductMetadata", () => {
  test("uses the search title and description for the page and its previews", () => {
    const metadata = getProductMetadata(
      {
        ...deck,
        seoTitle: "Classic 8.25 maple skateboard deck",
        seoDescription: "A seven-ply maple deck that pops.",
      },
      options,
    );

    assert.deepEqual(metadata.title, {
      absolute: "Classic 8.25 maple skateboard deck",
    });
    assert.equal(metadata.description, "A seven-ply maple deck that pops.");
    assert.equal(
      metadata.openGraph?.title,
      "Classic 8.25 maple skateboard deck",
    );
    assert.equal(
      metadata.openGraph?.description,
      "A seven-ply maple deck that pops.",
    );
    assert.equal(metadata.twitter?.title, "Classic 8.25 maple skateboard deck");
    assert.equal(
      metadata.twitter?.description,
      "A seven-ply maple deck that pops.",
    );
  });

  test("falls back to the name and description when the search fields are empty", () => {
    const metadata = getProductMetadata(deck, options);

    assert.equal(metadata.title, "Classic Deck");
    assert.equal(metadata.description, deck.description);
    assert.equal(metadata.openGraph?.title, "Classic Deck");
    assert.equal(metadata.openGraph?.description, deck.description);
    assert.equal(metadata.twitter?.title, "Classic Deck");
    assert.equal(metadata.twitter?.description, deck.description);
    assert.deepEqual(metadata.alternates, options.alternates);
  });

  test("falls back for each field on its own", () => {
    const metadata = getProductMetadata(
      { ...deck, description: null, seoTitle: "Maple deck" },
      options,
    );

    assert.deepEqual(metadata.title, { absolute: "Maple deck" });
    assert.equal(metadata.description, undefined);
    assert.equal(metadata.openGraph?.description, undefined);
  });
});

describe("product search preview", () => {
  test("shows the title the store's title template builds without a search title", () => {
    assert.equal(
      getProductSearchTitle(deck, options.storeName),
      "Classic Deck · Kickflip Supply",
    );
    assert.equal(
      getProductSearchTitle(
        { ...deck, seoTitle: "Maple deck" },
        options.storeName,
      ),
      "Maple deck",
    );
  });

  test("shows the search description, then the description", () => {
    assert.equal(getProductSearchDescription(deck), deck.description);
    assert.equal(
      getProductSearchDescription({ ...deck, seoDescription: "Pops." }),
      "Pops.",
    );
    assert.equal(
      getProductSearchDescription({ description: null, seoDescription: null }),
      null,
    );
  });
});
