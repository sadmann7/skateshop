import { cacheLife, cacheTag } from "next/cache";

import { cacheTags } from "@/lib/cache-tags";
import {
  describePayoutSchedule,
  getPaymentsState,
  summarizePayouts,
} from "@/lib/payments";
import { getStripe } from "@/lib/stripe";

export async function getStorePayments(
  stripeAccountId: string,
  currency: string,
) {
  "use cache";
  cacheLife("minutes");
  cacheTag(cacheTags.payments(stripeAccountId));

  const stripe = getStripe();
  const options = { stripeAccount: stripeAccountId, timeout: 8000 };
  const [account, balance, payouts] = await Promise.all([
    stripe.accounts.retrieve(stripeAccountId, {}, { timeout: 8000 }),
    stripe.balance.retrieve({}, options),
    stripe.payouts.list({ limit: 10 }, options),
  ]);
  const payoutAccount = account.external_accounts?.data.find(
    (external) =>
      external.currency === currency && external.default_for_currency,
  );

  return {
    ...getPaymentsState(account),
    ...summarizePayouts(balance, payouts.data, currency),
    schedule: describePayoutSchedule(account.settings?.payouts?.schedule),
    payoutAccount: payoutAccount
      ? {
          kind: payoutAccount.object === "card" ? "card" : "bank account",
          last4: payoutAccount.last4,
        }
      : null,
  };
}

export type StorePayments = Awaited<ReturnType<typeof getStorePayments>>;
