export const storeSortOptions = [
  "featured",
  "newest",
  "price-asc",
  "price-desc",
] as const;

export type StoreSort = (typeof storeSortOptions)[number];

export const minProductsForSort = 9;

export function parseStoreSort(
  value: string | string[] | null | undefined,
): StoreSort {
  const raw = Array.isArray(value) ? value[0] : value;
  if (
    raw === "newest" ||
    raw === "price-asc" ||
    raw === "price-desc" ||
    raw === "featured"
  ) {
    return raw;
  }
  return "featured";
}

export function sortStoreProducts<
  T extends { price: number; createdAt: number },
>(products: readonly T[], sort: StoreSort): T[] {
  if (sort === "featured") return [...products];
  const indexed = products.map((product, index) => ({ product, index }));
  indexed.sort((a, b) => {
    let diff = 0;
    if (sort === "newest") diff = b.product.createdAt - a.product.createdAt;
    else if (sort === "price-asc") diff = a.product.price - b.product.price;
    else if (sort === "price-desc") diff = b.product.price - a.product.price;
    return diff !== 0 ? diff : a.index - b.index;
  });
  return indexed.map((entry) => entry.product);
}
