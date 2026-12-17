import { findStoreAccess } from "@/lib/store-access";

export async function getPaymentsStore(slug: string) {
  const store = await findStoreAccess(slug, "payments");
  return store ? { userId: store.userId, store } : null;
}
