import { auth } from "@clerk/nextjs/server";
import { getMemberStore } from "@skateshop/db/dashboard";
import { canStoreRole, type StorePermission } from "@skateshop/db/store-roles";
import { notFound } from "next/navigation";
import { cache } from "react";

import { getDb } from "@/lib/db";

const findMembership = cache(async (slug: string) => {
  const { userId } = await auth();
  if (!userId) return { userId: null, store: null };
  const store = await getMemberStore(await getDb(), userId, slug);
  return { userId, store: store ? { ...store, userId } : null };
});

/** The signed-in user's store and role, or a 404 when they don't belong to it. */
export const requireStoreMember = cache(async (slug: string) => {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const { store } = await findMembership(slug);
  if (!store) notFound();
  return store;
});

/** The signed-in user's store, or a 404 when their role can't use this part of it. */
export async function requireStoreAccess(
  slug: string,
  permission: StorePermission,
) {
  const store = await requireStoreMember(slug);
  if (!canStoreRole(store.role, permission)) notFound();
  return store;
}

/** The signed-in user's store when their role can use this part of it, for route handlers that answer with a status instead of a page. */
export async function findStoreAccess(
  slug: string,
  permission: StorePermission,
) {
  const { store } = await findMembership(slug);
  if (!store || !canStoreRole(store.role, permission)) return null;
  return store;
}

export type StoreAccess = Awaited<ReturnType<typeof requireStoreMember>>;
