import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getPageSlugError,
  pageTranslationField,
  parsePageForm,
} from "./page-form.ts";

function parseKind(kind?: string) {
  const data = new FormData();
  data.set("title", "Terms");
  data.set("slug", "terms");
  if (kind !== undefined) data.set("kind", kind);
  return parsePageForm(data, { locale: "en" });
}

describe("parsePageForm", () => {
  test("parses a translated page and sanitizes rich text", () => {
    const data = new FormData();
    data.set("title", "Shipping");
    data.set("slug", "shipping");
    data.set(
      "body",
      '<p>Ships fast.</p><script>alert(1)</script><p><a href="javascript:evil()">bad</a></p>',
    );
    data.set("linkInFooterHelp", "true");
    data.set(pageTranslationField("es", "title"), "Envíos");
    data.set(pageTranslationField("es", "slug"), "envios");
    data.set(pageTranslationField("es", "body"), "<p>Envío rápido.</p>");

    const result = parsePageForm(data, {
      locale: "en",
      translationLocales: ["es"],
    });
    assert.ok(result.page);
    assert.equal(result.page.title, "Shipping");
    assert.equal(result.page.slug, "shipping");
    assert.equal(result.page.body, "<p>Ships fast.</p><p>bad</p>");
    assert.equal(result.page.linkInFooterHelp, true);
    assert.deepEqual(result.page.translations, [
      {
        locale: "es",
        title: "Envíos",
        slug: "envios",
        body: "<p>Envío rápido.</p>",
      },
    ]);
  });

  test("rejects missing titles and invalid slugs", () => {
    const data = new FormData();
    data.set("title", "");
    data.set("slug", "Bad Slug!");
    data.set("body", "");

    const result = parsePageForm(data, { locale: "en" });
    assert.ok(result.errors);
    assert.ok(result.errors.title);
    assert.ok(result.errors.slug);
    assert.equal(getPageSlugError("shipping-info"), null);
  });

  test("rejects oversized raw bodies before sanitizing", () => {
    const nested = "<b>".repeat(330_000);
    const data = new FormData();
    data.set("title", "Shipping");
    data.set("slug", "shipping");
    data.set("body", nested);
    data.set(pageTranslationField("es", "title"), "Envíos");
    data.set(pageTranslationField("es", "slug"), "envios");
    data.set(pageTranslationField("es", "body"), nested);

    const start = performance.now();
    const result = parsePageForm(data, {
      locale: "en",
      translationLocales: ["es"],
    });
    assert.ok(performance.now() - start < 100);
    assert.ok(result.errors?.body);
    assert.ok(result.errors?.[pageTranslationField("es", "body")]);
  });
  test("reads the page kind and rejects unknown kinds", () => {
    assert.equal(parseKind("terms").page?.kind, "terms");
    assert.equal(parseKind("privacy").page?.kind, "privacy");
    assert.equal(parseKind("refund").page?.kind, "refund");
    assert.equal(parseKind("shipping").page?.kind, "shipping");
    assert.equal(parseKind("none").page?.kind, null);
    assert.equal(parseKind().page?.kind, null);
    assert.equal(
      parseKind("returns").errors?.kind,
      "Choose a policy from the list.",
    );
  });
});
