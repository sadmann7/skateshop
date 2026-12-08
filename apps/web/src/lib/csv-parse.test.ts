import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { detectDelimiter, parseCsv } from "./csv-parse.ts";

describe("parseCsv", () => {
  test("reads quoted fields with commas, quotes and line breaks", () => {
    assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi""\nthere"\n\n1,\n'), [
      { row: 1, cells: ["a", "b"] },
      { row: 2, cells: ["x, y", 'say "hi"\nthere'] },
      { row: 4, cells: ["1", ""] },
    ]);
  });

  test("reads fields split by another delimiter", () => {
    assert.deepEqual(parseCsv('a;"b;c"\n1;2', ";"), [
      { row: 1, cells: ["a", "b;c"] },
      { row: 2, cells: ["1", "2"] },
    ]);
  });
});

describe("detectDelimiter", () => {
  test("picks a semicolon or tab only when the first line has no comma", () => {
    assert.equal(detectDelimiter("Handle,Title;x\n"), ",");
    assert.equal(detectDelimiter("Handle;Title;Price\nsemi;Semi;49,99"), ";");
    assert.equal(detectDelimiter("Handle\tTitle\n"), "\t");
    assert.equal(detectDelimiter("Handle\n"), ",");
  });
});
