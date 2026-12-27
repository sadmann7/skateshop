import assert from "node:assert/strict";
import { test } from "node:test";

import {
  maxLandingNameLength,
  parseLandingChoices,
} from "./landing-choices.ts";

const goodsIds = ["pottery", "plants"];

function parse(value: unknown) {
  return parseLandingChoices(JSON.stringify(value), goodsIds);
}

test("saved landing choices come back", () => {
  const saved = { name: "Fern & Clay", baseColor: "olive", goodsId: "plants" };
  assert.deepEqual(parse(saved), saved);
});

test("unknown landing choices are dropped one by one", () => {
  assert.deepEqual(
    parse({ name: "Fern", baseColor: "zinc", goodsId: "cars" }),
    { name: "Fern" },
  );
  assert.deepEqual(parse({ name: 4, baseColor: null, goodsId: "plants" }), {
    goodsId: "plants",
  });
  assert.equal(
    parse({ name: "a".repeat(200) }).name?.length,
    maxLandingNameLength,
  );
});

test("unreadable landing choices are ignored", () => {
  for (const text of [null, "", "{", "null", "4", '"blue"', "[]"]) {
    assert.deepEqual(parseLandingChoices(text, goodsIds), {});
  }
});
