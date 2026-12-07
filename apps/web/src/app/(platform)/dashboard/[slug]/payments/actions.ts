"use server";

import { updateTag } from "next/cache";

import { syncStripeAccount } from "@/lib/connect-sync";
import { getPaymentsStore } from "@/lib/payments-owner";

export async function refreshPaymentsStatus(slug: string) {
  const owner = await getPaymentsStore(slug);
  if (!owner?.store.stripeAccountId) return false;
  return syncStripeAccount(owner.store.stripeAccountId, updateTag);
}
