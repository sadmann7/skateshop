"use server";

import { auth } from "@clerk/nextjs/server";
import { claimStripeAccount, getOwnerStore } from "@skateshop/db/dashboard";

import {
  accountSessionComponents,
  getAccountCreateParams,
} from "@/lib/connect";
import { syncStripeAccount } from "@/lib/connect-sync";
import { getDb } from "@/lib/db";
import { getStripe } from "@/lib/stripe";
import { getSignedInUserEmail } from "@/lib/users";

async function getStoreForOwner(slug: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Sign in to manage payments.");

  const store = await getOwnerStore(getDb(), userId, slug);
  if (!store) throw new Error("Store not found.");
  return { userId, store };
}

export async function createAccountSession(slug: string) {
  const { userId, store } = await getStoreForOwner(slug);
  const stripe = getStripe();

  let accountId = store.stripeAccountId;
  if (!accountId) {
    const account = await stripe.v2.core.accounts.create(
      getAccountCreateParams({
        name: store.name,
        currency: store.currency,
        contactEmail: await getSignedInUserEmail(userId),
      }),
      { idempotencyKey: `store-account-${store.id}` },
    );
    accountId = await claimStripeAccount(getDb(), store.id, account.id);
    if (!accountId) throw new Error("Could not link the Stripe account.");
  }

  const session = await stripe.accountSessions.create({
    account: accountId,
    components: accountSessionComponents,
  });
  return session.client_secret;
}

export async function refreshPaymentsStatus(slug: string) {
  const { store } = await getStoreForOwner(slug);
  if (!store.stripeAccountId) return false;
  return syncStripeAccount(store.stripeAccountId);
}
