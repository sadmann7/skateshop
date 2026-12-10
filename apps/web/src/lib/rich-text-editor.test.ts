import { demoStores } from "@skateshop/db/seed-data";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { generateHTML, generateJSON } from "@tiptap/html/server";
import { StarterKit } from "@tiptap/starter-kit";
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createRichTextExtensions } from "./rich-text-extensions.ts";
import { sanitizeRichText } from "./rich-text.ts";

const imageOrigin = "https://abc123.ufs.sh";

const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    trailingNode: false,
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  ...createRichTextExtensions(imageOrigin),
];

function loadAndSave(html: string) {
  const loaded = generateHTML(
    generateJSON(html, editorExtensions),
    editorExtensions,
  );
  return sanitizeRichText(loaded, { imageOrigin });
}

const everyAllowedTag = [
  "<h2>Shipping</h2>",
  "<h3>Rates</h3>",
  "<p>Ships in <strong>two</strong> <em>working</em> days with <code>UPS</code>.<br />Tracking follows.</p>",
  '<p><a href="/pages/returns">Returns</a> and <a href="https://example.com/track" target="_blank" rel="noopener noreferrer">tracking</a>.</p>',
  "<ul><li>Decks</li><li>Wheels<ul><li>52 mm</li></ul></li></ul>",
  "<ol><li>Pack</li><li>Ship</li></ol>",
  "<blockquote><p>Fast and careful.</p></blockquote>",
  "<hr />",
  "<table><thead><tr><th>Region</th><th>Rate</th></tr></thead><tbody><tr><td>United States</td><td>$8</td></tr></tbody></table>",
  `<img src="${imageOrigin}/f/deck-key" alt="A maple deck" width="1200" height="800" />`,
].join("");

describe("rich text editor round trip", () => {
  const seededBodies = demoStores.flatMap((store) =>
    (store.pages ?? []).flatMap((page) =>
      page.translations.map((translation) => ({
        name: `${store.slug} ${translation.locale} ${translation.slug}`,
        body: translation.body,
      })),
    ),
  );

  test("covers the seeded pages", () => {
    assert.ok(seededBodies.length >= 10);
  });

  for (const { name, body } of seededBodies) {
    test(`keeps the seeded ${name} page unchanged`, () => {
      assert.equal(sanitizeRichText(body, { imageOrigin }), body);
      assert.equal(loadAndSave(body), body);
    });
  }

  test("keeps a page with every allowed tag unchanged", () => {
    assert.equal(
      sanitizeRichText(everyAllowedTag, { imageOrigin }),
      everyAllowedTag,
    );
    assert.equal(loadAndSave(everyAllowedTag), everyAllowedTag);
  });
});

describe("rich text images", () => {
  test("the editor only loads images the sanitizer keeps", () => {
    const html = [
      `<img src="${imageOrigin}/f/key" alt="A deck">`,
      '<img src="https://cdn.example.com/x.jpg" alt="Hotlinked">',
      `<img src="${imageOrigin}/f/other">`,
    ].join("");
    const loaded = generateHTML(
      generateJSON(html, editorExtensions),
      editorExtensions,
    );
    assert.equal(
      sanitizeRichText(loaded, { imageOrigin }),
      `<img src="${imageOrigin}/f/key" alt="A deck" />`,
    );
    assert.equal(loaded.match(/<img /g)?.length, 1);
  });

  test("keeps uploaded images that have alt text", () => {
    const html = `<img src="${imageOrigin}/f/key" alt="A deck" />`;
    assert.equal(sanitizeRichText(html, { imageOrigin }), html);
  });

  test("drops images from other hosts, without alt text or without an upload host", () => {
    const html = [
      '<img src="https://evil.example.com/f/key" alt="Elsewhere">',
      '<img src="https://other.ufs.sh/f/key" alt="Other app">',
      `<img src="${imageOrigin}/key" alt="Not a file path">`,
      `<img src="${imageOrigin}/f/key">`,
      `<img src="${imageOrigin}/f/key" alt="  ">`,
      `<img src="${imageOrigin}/f/key" alt="A deck" onerror="alert(1)" style="width:9999px">`,
      '<img src="data:image/png;base64,AAAA" alt="Inline">',
    ].join("");
    assert.equal(
      sanitizeRichText(html, { imageOrigin }),
      `<img src="${imageOrigin}/f/key" alt="A deck" />`,
    );
    assert.equal(
      sanitizeRichText(`<img src="${imageOrigin}/f/key" alt="A deck">`),
      "",
    );
  });
});
