import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, test } from "node:test";

import { demoStores } from "./seed-data.ts";
import { seedCreditsMarkdown, seedImageDirectory } from "./seed-images.ts";

const publicDirectory = new URL("../../../apps/web/public", import.meta.url)
  .pathname;
const maxBytes = 400 * 1024;

function readWebpSize(bytes: Buffer) {
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return {
      width: bytes.readUIntLE(24, 3) + 1,
      height: bytes.readUIntLE(27, 3) + 1,
    };
  }
  if (chunk === "VP8 ") {
    return {
      width: bytes.readUInt16LE(26) & 0x3fff,
      height: bytes.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`Unknown WebP chunk ${chunk}.`);
}

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

const products = demoStores.flatMap((store) =>
  store.products.map((product) => ({ store: store.slug, product })),
);

describe("seed images", () => {
  test("every image is a square WebP in public/ at its declared size", () => {
    for (const { product } of products) {
      for (const image of product.images) {
        assert.ok(
          image.url.startsWith(`${seedImageDirectory}/`),
          `${image.url} is not served from ${seedImageDirectory}.`,
        );
        const path = join(publicDirectory, image.url);
        const bytes = readFileSync(path);
        assert.ok(
          bytes.length <= maxBytes,
          `${image.url} is ${Math.round(bytes.length / 1024)} KB.`,
        );
        assert.deepEqual(
          readWebpSize(bytes),
          { width: image.width, height: image.height },
          image.url,
        );
        assert.equal(image.width, image.height, image.url);
        assert.ok(image.width >= 1000, `${image.url} is under 1000px.`);
        assert.ok(image.alt.trim(), `${image.url} has no alt text.`);
        assert.match(image.credit, /, https:\/\//, image.url);
      }
    }
  });

  test("every product has its own gallery", () => {
    for (const store of demoStores) {
      const urls = store.products.flatMap((product) =>
        product.images.map((image) => image.url),
      );
      assert.equal(new Set(urls).size, urls.length, store.slug);
      for (const product of store.products) {
        const credits = product.images.map((image) => image.credit);
        assert.equal(
          new Set(credits).size,
          credits.length,
          `${product.translations[0]?.slug} repeats a photo.`,
        );
        assert.ok(
          product.images.length >= 2 && product.images.length <= 5,
          `${product.translations[0]?.slug} has ${product.images.length} images.`,
        );
      }
    }
  });

  test("every file in the seed image directory is used and credited", () => {
    const directory = join(publicDirectory, seedImageDirectory);
    const used = new Set(
      products.flatMap(({ product }) =>
        product.images.map((image) => image.url),
      ),
    );
    for (const path of listFiles(directory)) {
      if (path === join(directory, "CREDITS.md")) continue;
      const url = `/${relative(publicDirectory, path)}`;
      assert.ok(used.has(url), `${url} is not used by the seed.`);
    }
    assert.equal(
      readFileSync(join(directory, "CREDITS.md"), "utf8"),
      seedCreditsMarkdown(),
      "CREDITS.md is out of date. Run pnpm -F @skateshop/db seed:credits.",
    );
  });
});
