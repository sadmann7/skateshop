import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";

import { getDb } from "@/lib/db";

export async function getPaymentsStore(slug: string) {
  const { userId } = await auth();
  if (!userId) return null;

  const store = await getOwnerStore(await getDb(), userId, slug);
  return store ? { userId, store } : null;
}
