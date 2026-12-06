import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { readImageSize } from "./product-images.ts";

function png(width: number, height: number) {
  const bytes = new Uint8Array(33);
  const view = new DataView(bytes.buffer);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function jpeg(width: number, height: number, orientation: number) {
  const tiff = [
    0x4d,
    0x4d,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x00,
    0x08,
    0x00,
    0x01,
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    orientation,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
  ];
  const exif = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    0x00,
    exif.length + 2,
    ...exif,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);
}

describe("readImageSize", () => {
  test("reads the width and height", () => {
    assert.deepEqual(readImageSize(png(1200, 900)), {
      width: 1200,
      height: 900,
    });
  });

  test("turns the size for a photo rotated a quarter turn", () => {
    assert.deepEqual(readImageSize(jpeg(1600, 1200, 1)), {
      width: 1600,
      height: 1200,
    });
    assert.deepEqual(readImageSize(jpeg(1600, 1200, 6)), {
      width: 1200,
      height: 1600,
    });
  });

  test("gives no size for bytes that aren't an image", () => {
    assert.deepEqual(readImageSize(new TextEncoder().encode("not an image")), {
      width: null,
      height: null,
    });
  });
});
