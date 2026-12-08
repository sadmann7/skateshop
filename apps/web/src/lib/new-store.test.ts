import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getSlugError,
  parseNewStore,
  parseStoreSettings,
} from "./new-store.ts";
import { toSlug } from "./slug.ts";

function form(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const item of [value].flat()) data.append(name, item);
  }
  return data;
}

const valid = {
  name: "Ollie Supply",
  slug: "ollie",
  country: "ca",
  locales: ["en", "es"],
  defaultLocale: "en",
};

describe("parseNewStore", () => {
  test("takes the currency from the country", () => {
    assert.deepEqual(parseNewStore(form(valid)).store, {
      name: "Ollie Supply",
      slug: "ollie",
      country: "ca",
      currency: "cad",
      locales: ["en", "es"],
      defaultLocale: "en",
    });
  });

  test("names each field that's wrong", () => {
    const { errors } = parseNewStore(
      form({
        name: " ",
        slug: "www",
        country: "xx",
        locales: ["en", "fr"],
        defaultLocale: "es",
      }),
    );
    assert.deepEqual(Object.keys(errors ?? {}).sort(), [
      "country",
      "defaultLocale",
      "name",
      "slug",
    ]);
  });

  test("needs at least one language", () => {
    const { errors } = parseNewStore(
      form({ ...valid, locales: [], defaultLocale: "en" }),
    );
    assert.ok(errors?.locales);
  });
});

describe("parseStoreSettings", () => {
  test("parses unlocked settings with country and description", () => {
    const { settings } = parseStoreSettings(
      form({
        name: "Kickflip Supply",
        description: "Decks and wheels.",
        country: "de",
        locales: ["en", "de"],
        defaultLocale: "de",
      }),
      { isCountryLocked: false },
    );
    assert.deepEqual(settings, {
      name: "Kickflip Supply",
      description: "Decks and wheels.",
      country: "de",
      currency: "eur",
      locales: ["en", "de"],
      defaultLocale: "de",
    });
  });

  test("omits country and currency when locked to a Stripe account", () => {
    const { settings } = parseStoreSettings(
      form({
        name: "Kickflip Supply",
        description: " ",
        country: "xx",
        locales: ["en", "es"],
        defaultLocale: "en",
      }),
      { isCountryLocked: true },
    );
    assert.deepEqual(settings, {
      name: "Kickflip Supply",
      description: null,
      locales: ["en", "es"],
      defaultLocale: "en",
    });
  });

  test("rejects descriptions over 300 characters and missing default locales", () => {
    const { errors } = parseStoreSettings(
      form({
        name: "Kickflip Supply",
        description: "a".repeat(301),
        country: "us",
        locales: ["en"],
        defaultLocale: "es",
      }),
      { isCountryLocked: false },
    );
    assert.ok(errors?.description);
    assert.ok(errors?.defaultLocale);
  });
});

describe("getSlugError", () => {
  test("accepts a slug that works as a subdomain", () => {
    assert.equal(getSlugError("kickflip-2"), null);
  });

  test("refuses reserved, malformed and empty slugs", () => {
    for (const slug of [
      "",
      "ab",
      "-ab",
      "a--b",
      "Kick",
      "api",
      "clerk",
      "webmail",
      "staging",
    ]) {
      assert.ok(getSlugError(slug), slug);
    }
  });
});

describe("toSlug", () => {
  test("turns a store name into a subdomain", () => {
    assert.equal(toSlug("Ollie Supply Co."), "ollie-supply-co");
    assert.equal(toSlug("Café Rodé"), "cafe-rode");
    assert.equal(toSlug("  --Skate--  "), "skate");
  });
});
