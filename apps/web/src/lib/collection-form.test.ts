import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  collectionTranslationField,
  getCollectionSlugError,
  parseCollectionForm,
} from "./collection-form.ts";

function formData(fields: [string, string][]) {
  const data = new FormData();
  for (const [name, value] of fields) data.append(name, value);
  return data;
}

const es = (field: "name" | "description" | "slug") =>
  collectionTranslationField("es", field);

describe("getCollectionSlugError", () => {
  test("accepts lowercase words joined by single hyphens", () => {
    assert.equal(getCollectionSlugError("street-decks"), null);
    assert.equal(getCollectionSlugError("ألواح-الشارع"), null);
    assert.ok(getCollectionSlugError(""));
    assert.ok(getCollectionSlugError("Street"));
    assert.ok(getCollectionSlugError("street--decks"));
    assert.ok(getCollectionSlugError("a".repeat(101)));
  });
});

describe("parseCollectionForm", () => {
  test("reads the default language and each translation", () => {
    const result = parseCollectionForm(
      formData([
        ["name", " Decks "],
        ["slug", "Decks"],
        ["description", ""],
        [es("name"), "Tablas"],
        [es("description"), "Para la calle."],
        [es("slug"), ""],
      ]),
      { locale: "en", translationLocales: ["en", "es"] },
    );
    assert.deepEqual(result, {
      collection: {
        locale: "en",
        name: "Decks",
        description: null,
        slug: "decks",
        translations: [
          {
            locale: "es",
            name: "Tablas",
            description: "Para la calle.",
            slug: "tablas",
          },
        ],
      },
    });
  });

  test("builds the URL from a translated name in another script", () => {
    const result = parseCollectionForm(
      formData([
        ["name", "Decks"],
        ["slug", "decks"],
        [collectionTranslationField("ar", "name"), "ألواح"],
        [collectionTranslationField("ar", "slug"), ""],
      ]),
      { locale: "en", translationLocales: ["ar"] },
    );
    assert.equal(result.collection?.translations?.[0]?.slug, "ألواح");
  });

  test("points out a missing name, a bad URL and a description without a name", () => {
    const result = parseCollectionForm(
      formData([
        ["name", ""],
        ["slug", "bad url"],
        [es("name"), ""],
        [es("description"), "Sin nombre."],
      ]),
      { locale: "en", translationLocales: ["es"] },
    );
    assert.deepEqual(
      Object.keys(result.errors ?? {}).sort(),
      ["name", "slug", es("name")].sort(),
    );
  });

  test("ignores languages the store doesn't offer", () => {
    const result = parseCollectionForm(
      formData([
        ["name", "Decks"],
        ["slug", "decks"],
        [collectionTranslationField("de", "name"), "Decks"],
      ]),
      { locale: "en", translationLocales: ["es"] },
    );
    assert.deepEqual(result.collection?.translations, []);
  });
});
