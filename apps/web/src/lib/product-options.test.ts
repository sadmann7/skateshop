import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  countOptionVariants,
  getVariantLabel,
  type OptionDraft,
  type OptionVariant,
  syncOptionVariants,
  toFirstOption,
} from "./product-options.ts";

const size: OptionDraft = {
  key: "size",
  name: "Size",
  names: {},
  values: [
    { key: "52", value: "52mm", names: { es: "52 mm" } },
    { key: "54", value: "54mm", names: {} },
  ],
};
const hardness: OptionDraft = {
  key: "hardness",
  name: "Hardness",
  names: {},
  values: [
    { key: "99", value: "99A", names: {} },
    { key: "101", value: "101A", names: {} },
  ],
};

function variant(
  key: string,
  optionValues: OptionVariant["optionValues"] = {},
  isOrdered = false,
): OptionVariant {
  return { key, name: key, isOrdered, optionValues };
}

function create(optionValues: OptionVariant["optionValues"]) {
  return variant(`new:${Object.values(optionValues).join("+")}`, optionValues);
}

describe("syncOptionVariants", () => {
  test("makes one variant for each combination, in option order", () => {
    const result = syncOptionVariants([size, hardness], [], create);
    assert.deepEqual(
      result.map((item) => item.key),
      ["new:52+99", "new:52+101", "new:54+99", "new:54+101"],
    );
  });

  test("keeps the rows whose values remain and adds the missing ones", () => {
    const kept = variant("a", { size: "54" });
    const result = syncOptionVariants([size], [kept], create);
    assert.deepEqual(
      result.map((item) => item.key),
      ["new:52", "a"],
    );
    assert.deepEqual(result[1], kept);
  });

  test("puts existing rows on the first value of a new option", () => {
    const result = syncOptionVariants(
      [size, hardness],
      [variant("a", { size: "52" }), variant("b", { size: "54" })],
      create,
    );
    assert.deepEqual(
      result.map((item) => [item.key, item.optionValues]),
      [
        ["a", { size: "52", hardness: "99" }],
        ["new:52+101", { size: "52", hardness: "101" }],
        ["b", { size: "54", hardness: "99" }],
        ["new:54+101", { size: "54", hardness: "101" }],
      ],
    );
  });

  test("drops rows whose value was removed and merges rows when an option goes", () => {
    const rows = [
      variant("a", { size: "52", hardness: "99" }),
      variant("b", { size: "52", hardness: "101" }),
      variant("c", { size: "54", hardness: "99" }),
    ];
    assert.deepEqual(
      syncOptionVariants(
        [{ ...size, values: size.values.slice(1) }, hardness],
        rows,
        create,
      ).map((item) => item.key),
      ["c", "new:54+101"],
    );
    assert.deepEqual(
      syncOptionVariants([size], rows, create).map((item) => item.key),
      ["a", "c"],
    );
  });

  test("skips options without values and clears values when none are left", () => {
    const rows = [variant("a", { size: "52" })];
    assert.deepEqual(
      syncOptionVariants(
        [size, { ...hardness, values: [] }],
        rows,
        create,
      ).map((item) => item.key),
      ["a", "new:54"],
    );
    assert.deepEqual(syncOptionVariants([], rows, create), [
      { ...rows[0], optionValues: {} },
    ]);
  });
});

describe("toFirstOption", () => {
  test("turns each variant's name into a value of the first option", () => {
    let next = 0;
    const result = toFirstOption(
      [variant("Small"), variant("Large"), variant("small")],
      () => `k${(next += 1)}`,
    );
    assert.deepEqual(
      result.option.values.map((value) => value.value),
      ["Small", "Large"],
    );
    assert.deepEqual(
      result.variants.map((item) => item.key),
      ["Small", "Large"],
    );
  });
});

describe("labels and counts", () => {
  test("names a variant after its values, translated when it can be", () => {
    const values = { size: "52", hardness: "101" };
    assert.equal(getVariantLabel([size, hardness], values), "52mm / 101A");
    assert.equal(
      getVariantLabel([size, hardness], values, "es"),
      "52 mm / 101A",
    );
  });

  test("counts the combinations of options that have values", () => {
    assert.equal(countOptionVariants([]), 0);
    assert.equal(countOptionVariants([size, hardness]), 4);
    assert.equal(countOptionVariants([size, { ...hardness, values: [] }]), 2);
  });
});
