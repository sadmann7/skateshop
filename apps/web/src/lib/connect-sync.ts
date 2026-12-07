import { setCanAcceptPayments } from "@skateshop/db/dashboard";

import { expireStoreCache } from "@/lib/cache-tags";
import { accountIncludes, canAccountAcceptPayments } from "@/lib/connect";
import { getDb } from "@/lib/db";
import { getStripe } from "@/lib/stripe";

export async function syncStripeAccount(accountId: string) {
  const account = await getStripe().v2.core.accounts.retrieve(accountId, {
    include: accountIncludes,
  });
  const canAcceptPayments = canAccountAcceptPayments(account);
  const changed = await setCanAcceptPayments(
    await getDb(),
    accountId,
    canAcceptPayments,
  );
  for (const store of changed) expireStoreCache(store.id);
  return canAcceptPayments;
}
