"use server";

import { auth } from "@clerk/nextjs/server";
import { createStore } from "@skateshop/db/dashboard";
import { storePolicyKinds } from "@skateshop/db/policies";
import { consumeRateLimit, refundRateLimit } from "@skateshop/db/rate-limits";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { type NewStoreErrors, parseNewStore } from "@/lib/new-store";
import { getStarterPolicyDrafts } from "@/lib/policy-drafts";
import { formatRetryAfter, storeCreationLimit } from "@/lib/rate-limit";
import { getSignedInUserEmail } from "@/lib/users";

export interface CreateStoreState {
  errors?: NewStoreErrors;
  formError?: string;
}

export async function createStoreAction(
  _state: CreateStoreState,
  formData: FormData,
): Promise<CreateStoreState> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const { store, errors } = parseNewStore(formData);
  if (!store) return { errors };

  const db = await getDb();
  const rateLimitKey = `store-create:${userId}`;
  const rateLimit = await consumeRateLimit(
    db,
    rateLimitKey,
    storeCreationLimit,
  );
  if (!rateLimit.isAllowed) {
    return {
      formError: `You've created several stores in a short time. Try again in ${formatRetryAfter(rateLimit.retryAfterSeconds)}.`,
    };
  }

  const policyDrafts = getStarterPolicyDrafts(storePolicyKinds, {
    locale: store.defaultLocale,
    storeName: store.name,
    ownerEmail: await getSignedInUserEmail(userId),
  });
  const result = await createStore(
    db,
    { ...store, ownerId: userId },
    policyDrafts,
  );
  if (result.error) await refundRateLimit(db, rateLimitKey);
  if (result.error === "store-limit") redirect("/dashboard/new");
  if (result.error === "slug-taken") {
    return { errors: { slug: "Another store already has this subdomain." } };
  }

  updateTag(cacheTags.storeSlug(store.slug));
  redirect(`/dashboard/${result.slug}`);
}
