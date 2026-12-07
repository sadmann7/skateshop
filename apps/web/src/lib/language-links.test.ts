import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getLanguageLinks, withSearch } from "./language-links.ts";

describe("getLanguageLinks", () => {
  test("lists each language with a link in the store's order", () => {
    assert.deepEqual(
      getLanguageLinks(["en", "es", "ar"], {
        ar: "/ar/loh",
        en: "/deck",
        es: "/es/tabla",
      }),
      [
        { locale: "en", href: "/deck" },
        { locale: "es", href: "/es/tabla" },
        { locale: "ar", href: "/ar/loh" },
      ],
    );
  });

  test("skips languages the page has no link for", () => {
    assert.deepEqual(
      getLanguageLinks(["en", "es", "de"], { en: "/deck", de: "/de/brett" }),
      [
        { locale: "en", href: "/deck" },
        { locale: "de", href: "/de/brett" },
      ],
    );
  });

  test("is empty for a store with one language", () => {
    assert.deepEqual(getLanguageLinks(["en"], { en: "/deck" }), []);
  });

  test("is empty when only one language has the page", () => {
    assert.deepEqual(getLanguageLinks(["en", "es"], { en: "/deck" }), []);
    assert.deepEqual(getLanguageLinks(["en", "es"], {}), []);
  });
});

describe("withSearch", () => {
  test("keeps the query when switching to another language's path", () => {
    assert.equal(
      withSearch("/es/tabla-clasica", "?sort=price&page=2"),
      "/es/tabla-clasica?sort=price&page=2",
    );
    assert.equal(
      withSearch("http://kickflip.localhost:3000/es", "sort=new"),
      "http://kickflip.localhost:3000/es?sort=new",
    );
  });

  test("leaves the link alone without a query", () => {
    assert.equal(withSearch("/es/tabla-clasica", ""), "/es/tabla-clasica");
    assert.equal(withSearch("/es/tabla-clasica", "?"), "/es/tabla-clasica");
  });

  test("joins a link that already has a query", () => {
    assert.equal(
      withSearch("/s/kickflip/es?x=1", "?sort=price"),
      "/s/kickflip/es?x=1&sort=price",
    );
  });
});
