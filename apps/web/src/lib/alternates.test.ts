import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getAlternates, getSitemapLanguages } from "./alternates.ts";

describe("getAlternates", () => {
  const hrefs = { en: "/deck", es: "/es/tabla", ar: "/ar/loh" };

  test("links every language and points x-default at the default locale", () => {
    assert.deepEqual(getAlternates(hrefs, "es", "en"), {
      canonical: "/es/tabla",
      languages: {
        en: "/deck",
        es: "/es/tabla",
        ar: "/ar/loh",
        "x-default": "/deck",
      },
    });
  });

  test("leaves out languages for a single-language store", () => {
    assert.deepEqual(getAlternates({ es: "/" }, "es", "es"), {
      canonical: "/",
    });
  });

  test("builds sitemap hreflang entries for multi-language pages", () => {
    assert.deepEqual(
      getSitemapLanguages(
        {
          en: "https://kickflip.skateshop.dev/pages/shipping",
          es: "https://kickflip.skateshop.dev/es/pages/envios",
        },
        "en",
      ),
      {
        en: "https://kickflip.skateshop.dev/pages/shipping",
        es: "https://kickflip.skateshop.dev/es/pages/envios",
        "x-default": "https://kickflip.skateshop.dev/pages/shipping",
      },
    );
    assert.equal(
      getSitemapLanguages(
        { en: "https://kickflip.skateshop.dev/pages/shipping" },
        "en",
      ),
      undefined,
    );
  });
});
