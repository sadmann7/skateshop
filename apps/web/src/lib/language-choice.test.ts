import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getPreferredLocale,
  hasChosenLanguage,
  rememberLanguageChoice,
} from "./language-choice.ts";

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

describe("rememberLanguageChoice", () => {
  test("holds a choice for the visit when storage refuses to save it", () => {
    const saved = new Map<string, string>();
    Object.assign(globalThis, {
      window: {
        localStorage: {
          getItem: (key: string) => saved.get(key) ?? null,
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
      },
    });
    assert.equal(hasChosenLanguage("kickflip"), false);
    rememberLanguageChoice("kickflip");
    assert.equal(hasChosenLanguage("kickflip"), true);
    assert.equal(hasChosenLanguage("rayo"), false);
  });
});
