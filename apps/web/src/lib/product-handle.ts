import { normalizeHandle, toHandle } from "./slug.ts";

export interface ProductHandle {
  value: string;
  isEdited: boolean;
}

export function renameProductHandle(
  handle: ProductHandle,
  name: string,
  locale: string,
): ProductHandle {
  if (handle.isEdited) return handle;
  return { value: toHandle(name, locale), isEdited: false };
}

export function editProductHandle(
  value: string,
  locale: string,
): ProductHandle {
  return { value: normalizeHandle(value, locale), isEdited: true };
}

export function getStoreUrlPreview(storeUrl: string, host: string) {
  if (storeUrl.startsWith("/")) return `${host}${storeUrl}`;
  return storeUrl.replace(/^https?:\/\//, "");
}
