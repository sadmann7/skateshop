import assert from "node:assert/strict";
import { test } from "node:test";

import {
  defaultLandingAccent,
  maxLandingNameLength,
  parseLandingChoices,
} from "./landing-choices.ts";
import { storeAccentPresets } from "./store-branding.ts";

const goodsIds = ["pottery", "plants"];

function parse(value: unknown) {
  return parseLandingChoices(JSON.stringify(value), goodsIds);
}

test("the landing page starts on a color the picker offers", () => {
  assert.ok(storeAccentPresets.some(({ hex }) => hex === defaultLandingAccent));
});

test("saved landing choices come back", () => {
  const saved = { name: "Fern & Clay", accent: "#1447E6", goodsId: "plants" };
  assert.deepEqual(parse(saved), saved);
});

test("unknown landing choices are dropped one by one", () => {
  assert.deepEqual(
    parse({ name: "Fern", accent: "#123456", goodsId: "cars" }),
    { name: "Fern" },
  );
  assert.deepEqual(parse({ name: 4, accent: null, goodsId: "plants" }), {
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
