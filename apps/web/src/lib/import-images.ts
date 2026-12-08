import { isIP } from "node:net";
import { UTApi } from "uploadthing/server";

import {
  maxProductImageBytes,
  productImageTypes,
  readImageSize,
} from "./product-images.ts";

const maxRedirects = 3;

/** Accepts only public https links, so an import can't make the server fetch from its own network. */
export function getIsPublicImageUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    isIP(host) === 0 &&
    host.includes(".") &&
    !/(^|\.)(localhost|local|internal|localdomain|home|lan)$/.test(host)
  );
}

async function fetchImage(url: string, signal: AbortSignal) {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (!getIsPublicImageUrl(current)) return null;
    const response = await fetch(current, {
      redirect: "manual",
      signal,
      headers: { Accept: productImageTypes.join(", ") },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current).toString();
      continue;
    }
    return response.ok ? response : null;
  }
  return null;
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxProductImageBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Downloads an image from a public link, checks its type and size like an upload, and stores it in Uploadthing, giving up when the signal aborts. */
export async function copyImportImage(url: string, signal: AbortSignal) {
  try {
    const response = await fetchImage(url, signal);
    if (!response) return null;
    const type = response.headers.get("content-type")?.split(";")[0]?.trim();
    const imageType = productImageTypes.find((item) => item === type);
    const length = Number(response.headers.get("content-length") ?? 0);
    if (!imageType || length > maxProductImageBytes) return null;

    const bytes = await readLimited(response);
    if (!bytes) return null;
    const name =
      new URL(url).pathname.split("/").pop()?.slice(0, 100) || "image";
    const uploaded = await new UTApi().uploadFiles(
      new File([bytes], name, { type: imageType }),
      { signal },
    );
    if (!uploaded.data) return null;
    return {
      key: uploaded.data.key,
      url: uploaded.data.ufsUrl,
      ...readImageSize(bytes),
    };
  } catch {
    return null;
  }
}
