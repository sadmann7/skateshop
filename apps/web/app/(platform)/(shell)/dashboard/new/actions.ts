"use server";

import { auth } from "@clerk/nextjs/server";
import { createStore } from "@skateshop/db/dashboard";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/lib/db";
import { type NewStoreErrors, parseNewStore } from "@/lib/new-store";
import { getStoreSlugTag } from "@/lib/storefront";

export interface CreateStoreState {
  errors?: NewStoreErrors;
}

export async function createStoreAction(
  _state: CreateStoreState,
  formData: FormData,
): Promise<CreateStoreState> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const { store, errors } = parseNewStore(formData);
  if (!store) return { errors };

  const result = await createStore(getDb(), { ...store, ownerId: userId });
  if (result.error === "store-limit") redirect("/dashboard/new");
  if (result.error === "slug-taken") {
    return { errors: { slug: "Another store already has this subdomain." } };
  }

  updateTag(getStoreSlugTag(store.slug));
  redirect(`/dashboard/${result.slug}/payments`);
}
