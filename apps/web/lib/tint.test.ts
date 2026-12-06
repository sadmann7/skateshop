import assert from "node:assert/strict";
import { test } from "node:test";

import { getInitials, getTint } from "./tint.ts";

test("takes the first letters of the first two words", () => {
  assert.equal(getInitials("Kickflip Supply"), "KS");
  assert.equal(getInitials("  grip   tape deluxe "), "GT");
  assert.equal(getInitials("Rayo"), "R");
});

test("takes one letter of an Arabic name", () => {
  assert.equal(getInitials("لوح البرق"), "ل");
});

test("gives the same seed the same tint", () => {
  assert.equal(getTint("kickflip"), getTint("kickflip"));
});
