import { revalidateTag } from "next/cache";

export const cacheTags = {
  store: (storeId: string) => `store:${storeId}`,
  storeSlug: (slug: string) => `store-slug:${slug}`,
};

export function expireTag(tag: string) {
  revalidateTag(tag, { expire: 0 });
}
