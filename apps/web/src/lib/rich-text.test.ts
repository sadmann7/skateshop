import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { richTextToPlainText, sanitizeRichText } from "./rich-text.ts";

describe("sanitizeRichText", () => {
  test("preserves safe formatting tags and normalizes aliases", () => {
    const html =
      "<h1>Shipping</h1><p>Ships in <b>two</b> <i>working</i> days.</p><ul><li>US: $8</li><li>Canada: $18</li></ul>";
    assert.equal(
      sanitizeRichText(html),
      "<h2>Shipping</h2><p>Ships in <strong>two</strong> <em>working</em> days.</p><ul><li>US: $8</li><li>Canada: $18</li></ul>",
    );
  });

  test("strips dangerous tags, event handlers, styles and comments", () => {
    const dirty =
      '<p onclick="alert(1)" style="color:red">Hello<!-- secret --><script>alert(1)</script><style>body{display:none}</style><svg onload="alert(2)"><script>x</script></svg><img src="x" onerror="alert(3)"> world</p>';
    assert.equal(sanitizeRichText(dirty), "<p>Hello world</p>");
  });

  test("allows only internal paths and https external links", () => {
    const html = [
      '<p><a href="/pages/returns" onclick="evil()">Returns</a></p>',
      '<p><a href="https://example.com/track">Track</a></p>',
      '<p><a href="javascript:alert(1)">Bad JS</a></p>',
      '<p><a href="&#106;avascript:alert(1)">Encoded JS</a></p>',
      '<p><a href="java&#x09;script:alert(1)">Tabbed JS</a></p>',
      '<p><a href="http://insecure.example.com">Insecure</a></p>',
      '<p><a href="//evil.com/phish">Protocol relative</a></p>',
      '<p><a href="data:text/html,<script>alert(1)</script>">Data URI</a></p>',
    ].join("");

    const result = sanitizeRichText(html, {
      resolveHref: (path) => `/s/kickflip/es${path}`,
    });

    assert.equal(
      result,
      [
        '<p><a href="/s/kickflip/es/pages/returns">Returns</a></p>',
        '<p><a href="https://example.com/track" target="_blank" rel="noopener noreferrer">Track</a></p>',
        "<p>Bad JS</p>",
        "<p>Encoded JS</p>",
        "<p>Tabbed JS</p>",
        "<p>Insecure</p>",
        "<p>Protocol relative</p>",
        "<p>Data URI</p>",
      ].join(""),
    );
  });

  test("balances unclosed tags and prevents HTML injection in text", () => {
    assert.equal(
      sanitizeRichText("<p><strong>Unclosed <em>tags"),
      "<p><strong>Unclosed <em>tags</em></strong></p>",
    );
    assert.equal(
      sanitizeRichText("<p>Price < 10 & > 5</p>"),
      "<p>Price &lt; 10 &amp; &gt; 5</p>",
    );
  });

  test("auto-closes paragraphs before block elements and drops empty paragraphs", () => {
    assert.equal(
      sanitizeRichText(
        "<p>Intro<div><ul><li>One</li><li>Two</li></ul></div></p><p><br></p><p>   </p><p>End</p>",
      ),
      "<p>Intro</p><ul><li>One</li><li>Two</li></ul><p>End</p>",
    );
    assert.equal(
      sanitizeRichText("<p><strong>Lead</strong><h2>Next</h2></p>"),
      "<p><strong>Lead</strong></p><h2>Next</h2>",
    );
  });

  test("handles slash-separated attributes and malformed closing tags without hanging", () => {
    assert.equal(sanitizeRichText('<a/href="javascript:alert(1)">x</a>'), "x");
    assert.equal(
      sanitizeRichText("<p>x</p</p><script>alert(1)</script>"),
      "<p>x</p>",
    );
    assert.equal(
      sanitizeRichText('<a/href="https://example.com">ok</a>'),
      '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">ok</a>',
    );
  });

  test("terminates quickly on thousands of malformed fuzz inputs", () => {
    const alphabet = ["<", ">", "/", "=", '"', "'", "a", "p"];
    let seed = 0x5eed1234;
    function nextRandom() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed;
    }

    const totalStart = performance.now();
    for (let index = 0; index < 3000; index++) {
      const length = 1 + (nextRandom() % 48);
      let input = "";
      for (let pos = 0; pos < length; pos++) {
        input += alphabet[nextRandom() % alphabet.length];
      }
      const start = performance.now();
      const output = sanitizeRichText(input);
      const elapsed = performance.now() - start;
      assert.ok(
        elapsed < 200,
        `Input #${index} (${JSON.stringify(input)}) took ${elapsed.toFixed(1)}ms`,
      );
      assert.equal(/<script\b/i.test(output), false);
      assert.equal(/javascript:/i.test(output), false);
    }
    assert.ok(performance.now() - totalStart < 5000);
  });

  test("caps deep tag nesting quickly", () => {
    const start = performance.now();
    const output = sanitizeRichText("<b>".repeat(33_000));
    assert.ok(performance.now() - start < 1000);
    assert.ok(output.length < 1000);
  });

  test("extracts plain text excerpt for metadata", () => {
    assert.equal(
      richTextToPlainText(
        "<p>Orders ship from Columbus, Ohio.</p><h2>Rates</h2><table><tbody><tr><td>US</td><td>$8</td></tr></tbody></table><ul><li>Fast</li></ul>",
      ),
      "Orders ship from Columbus, Ohio. Rates US $8 Fast",
    );
  });
});
