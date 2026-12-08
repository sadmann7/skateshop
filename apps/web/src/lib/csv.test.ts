import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createCsvStream, toCsvField, toCsvRow } from "./csv.ts";

describe("toCsvField", () => {
  test("quotes fields with commas, quotes or line breaks", () => {
    assert.equal(toCsvField("plain"), "plain");
    assert.equal(toCsvField('Deck, "pro"'), '"Deck, ""pro"""');
    assert.equal(toCsvField("two\nlines"), '"two\nlines"');
    assert.equal(toCsvField(null), "");
    assert.equal(toCsvField(3), "3");
  });

  test("keeps text that starts like a formula from running", () => {
    assert.equal(toCsvField("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(toCsvField("+1 555"), "'+1 555");
    assert.equal(toCsvField("@sum"), "'@sum");
    assert.equal(toCsvField("'-) Grip"), "''-) Grip");
    assert.equal(toCsvField("''=x"), "'''=x");
    assert.equal(toCsvField("'90s Deck"), "'90s Deck");
    assert.equal(toCsvField(-5), "-5");
  });
});

async function* batches() {
  yield [["a", 1]];
  yield [];
  yield [["b", 2]];
}

describe("createCsvStream", () => {
  test("writes a header with a byte order mark, then every batch", async () => {
    const bytes = new Uint8Array(
      await new Response(
        createCsvStream(["Name", "Count"], batches()),
      ).arrayBuffer(),
    );
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.equal(
      new TextDecoder().decode(bytes),
      `${toCsvRow(["Name", "Count"])}a,1\r\nb,2\r\n`,
    );
  });
});
