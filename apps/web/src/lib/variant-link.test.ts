import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { resolveVariant, withVariant } from "./variant-link.ts";

const small = { id: "small", isSoldOut: false };
const medium = { id: "medium", isSoldOut: false };
const large = { id: "large", isSoldOut: true };

describe("withVariant", () => {
  test("sets the variant and keeps the rest of the address", () => {
    assert.equal(
      withVariant("https://shop.test/es/tabla?utm=mail#reviews", "medium"),
      "https://shop.test/es/tabla?utm=mail&variant=medium#reviews",
    );
  });

  test("replaces the variant already in the address", () => {
    assert.equal(
      withVariant("https://shop.test/deck?variant=small", "medium"),
      "https://shop.test/deck?variant=medium",
    );
  });
});

describe("resolveVariant", () => {
  test("selects the requested variant", () => {
    const { selected } = resolveVariant([small, medium], "medium");
    assert.equal(selected, medium);
  });

  test("selects the first available variant when none is requested", () => {
    const { selected } = resolveVariant([large, small, medium], null);
    assert.equal(selected, small);
  });

  test("selects nothing in place of a sold out variant", () => {
    assert.deepEqual(resolveVariant([small, large], "large"), {
      selected: null,
      soldOut: large,
      isMissing: false,
    });
  });

  test("selects nothing in place of a variant the product no longer has", () => {
    assert.deepEqual(resolveVariant([small, large], "gone"), {
      selected: null,
      soldOut: null,
      isMissing: true,
    });
  });

  test("asks for no other choice when everything is sold out", () => {
    const extraLarge = { id: "extra-large", isSoldOut: true };
    for (const [requestedId, selected] of [
      ["extra-large", extraLarge],
      ["gone", large],
      [null, large],
    ] as const) {
      assert.deepEqual(resolveVariant([large, extraLarge], requestedId), {
        selected,
        soldOut: null,
        isMissing: false,
      });
    }
  });
});
