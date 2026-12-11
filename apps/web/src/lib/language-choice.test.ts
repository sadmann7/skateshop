import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getPreferredLocale } from "./language-choice.ts";

describe("getPreferredLocale", () => {
  test("picks the first browser language the store offers", () => {
    assert.equal(getPreferredLocale(["es-ES", "es", "en"], ["en", "es"]), "es");
    assert.equal(getPreferredLocale(["fr-FR", "de-AT"], ["en", "de"]), "de");
  });

  test("keeps a language the page may already be in", () => {
    assert.equal(getPreferredLocale(["en-US", "es"], ["en", "es"]), "en");
  });

  test("returns null when the store offers none of them", () => {
    assert.equal(getPreferredLocale(["fr-FR", "it"], ["en", "es"]), null);
    assert.equal(getPreferredLocale([], ["en"]), null);
  });
});
