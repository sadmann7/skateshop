import { revalidateTag } from "next/cache";

export const cacheTags = {
  store: (storeId: string) => `store:${storeId}`,
  storeSlug: (slug: string) => `store-slug:${slug}`,
};

export function expireStoreCache(storeId: string) {
  revalidateTag(cacheTags.store(storeId), { expire: 0 });
}
