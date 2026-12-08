import { cacheLife, cacheTag } from "next/cache";

import { cacheTags } from "@/lib/cache-tags";
import {
  describePayoutSchedule,
  getPaymentsState,
  getPayoutAccount,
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
    stripe.payouts.list({ limit: 10, expand: ["data.destination"] }, options),
  ]);
  const payoutAccount = getPayoutAccount(
    account.external_accounts?.data ?? [],
    currency,
  );

  return {
    ...getPaymentsState(account, payoutAccount),
    ...summarizePayouts(balance, payouts.data, currency),
    schedule: describePayoutSchedule(account.settings?.payouts?.schedule),
    payoutAccount,
  };
}

export async function getStorePaymentsStatus(
  stripeAccountId: string,
  currency: string,
) {
  "use cache";
  cacheLife("minutes");
  cacheTag(cacheTags.payments(stripeAccountId));

  const account = await getStripe().accounts.retrieve(
    stripeAccountId,
    {},
    { timeout: 8000 },
  );
  const payoutAccount = getPayoutAccount(
    account.external_accounts?.data ?? [],
    currency,
  );
  return getPaymentsState(account, payoutAccount).status;
}

export type StorePayments = Awaited<ReturnType<typeof getStorePayments>>;
