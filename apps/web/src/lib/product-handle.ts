import { toSlug } from "./slug.ts";

export interface ProductHandle {
  value: string;
  isEdited: boolean;
}

export function renameProductHandle(
  handle: ProductHandle,
  name: string,
): ProductHandle {
  if (handle.isEdited) return handle;
  return { value: toSlug(name), isEdited: false };
}

export function editProductHandle(value: string): ProductHandle {
  return { value: value.toLowerCase(), isEdited: true };
}

export function getStoreUrlPreview(storeUrl: string, host: string) {
  if (storeUrl.startsWith("/")) return `${host}${storeUrl}`;
  return storeUrl.replace(/^https?:\/\//, "");
}
