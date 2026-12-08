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
  test("picks the delimiter the header uses most outside quotes", () => {
    assert.equal(detectDelimiter("Handle,Title,Price\n").delimiter, ",");
    assert.equal(
      detectDelimiter('Handle;Title;Price;"Notes, internal"\n').delimiter,
      ";",
    );
    assert.equal(
      detectDelimiter("Handle\tTitle\tPrice, USD\n").delimiter,
      "\t",
    );
    assert.equal(detectDelimiter("Handle\n").delimiter, ",");
    assert.equal(
      detectDelimiter('Width (8");Handle;Title;Price\n').delimiter,
      ";",
    );
  });

  test("follows Excel's sep= line and leaves it out of the text", () => {
    assert.deepEqual(detectDelimiter("sep=;\r\nHandle;Title\n"), {
      delimiter: ";",
      body: "Handle;Title\n",
    });
  });
});
