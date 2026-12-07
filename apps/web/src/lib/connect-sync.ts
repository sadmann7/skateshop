import { setCanAcceptPayments } from "@skateshop/db/dashboard";
import {
  accountIncludes,
  canAccountAcceptPayments,
} from "@skateshop/db/stripe-account";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { getStripe } from "@/lib/stripe";

export async function syncStripeAccount(
  accountId: string,
  expire: (tag: string) => void,
) {
  const account = await getStripe().v2.core.accounts.retrieve(accountId, {
    include: accountIncludes,
  });
  const canAcceptPayments = canAccountAcceptPayments(account);
  const linked = await setCanAcceptPayments(
    await getDb(),
    accountId,
    canAcceptPayments,
  );
  for (const store of linked) expire(cacheTags.store(store.id));
  expire(cacheTags.payments(accountId));
  return canAcceptPayments;
}
