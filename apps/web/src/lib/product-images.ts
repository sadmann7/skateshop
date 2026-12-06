import { imageSize } from "image-size";

export const productImageTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export const maxProductImageBytes = 4 * 1024 * 1024;

export const maxImageAltLength = 250;

/** Reads the size an image displays at, turning it for EXIF orientations that rotate it a quarter turn. */
export function readImageSize(bytes: Uint8Array) {
  try {
    const { width, height, orientation } = imageSize(bytes);
    if (!width || !height) return { width: null, height: null };
    return orientation && orientation >= 5
      ? { width: height, height: width }
      : { width, height };
  } catch {
    return { width: null, height: null };
  }
}
