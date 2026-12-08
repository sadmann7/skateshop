import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { parseCsv } from "./csv-parse.ts";

describe("parseCsv", () => {
  test("reads quoted fields with commas, quotes and line breaks", () => {
    assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi""\nthere"\n\n1,\n'), [
      { row: 1, cells: ["a", "b"] },
      { row: 2, cells: ["x, y", 'say "hi"\nthere'] },
      { row: 4, cells: ["1", ""] },
    ]);
  });
});
