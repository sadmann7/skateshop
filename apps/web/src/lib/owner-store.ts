import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";
import { notFound } from "next/navigation";
import { cache } from "react";

import { getDb } from "@/lib/db";

export const requireOwnerStore = cache(async (slug: string) => {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const store = await getOwnerStore(await getDb(), userId, slug);
  if (!store) notFound();
  return store;
});
