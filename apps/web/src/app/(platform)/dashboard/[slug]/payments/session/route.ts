import { claimStripeAccount } from "@skateshop/db/dashboard";

import { cacheTags, expireTag } from "@/lib/cache-tags";
import {
  accountSessionComponents,
  getAccountCreateParams,
} from "@/lib/connect";
import { getDb } from "@/lib/db";
import { getPaymentsStore } from "@/lib/payments-owner";
import { getStripe } from "@/lib/stripe";
import { getSignedInUserEmail } from "@/lib/users";

export async function POST(
  _request: Request,
  { params }: RouteContext<"/dashboard/[slug]/payments/session">,
) {
  const { slug } = await params;
  const owner = await getPaymentsStore(slug);
  if (!owner) return new Response(null, { status: 404 });

  const { userId, store } = owner;
  const stripe = getStripe();

  let accountId = store.stripeAccountId;
  let closedAccountId: string | null = null;
  if (accountId) {
    const account = await stripe.v2.core.accounts.retrieve(accountId);
    if (account.closed) {
      closedAccountId = accountId;
      accountId = null;
    }
  }

  if (!accountId) {
    const account = await stripe.v2.core.accounts.create(
      getAccountCreateParams({
        name: store.name,
        country: store.country,
        currency: store.currency,
        contactEmail: await getSignedInUserEmail(userId),
      }),
      {
        idempotencyKey: closedAccountId
          ? `store-account-${store.id}-${store.country}-${store.currency}-after-${closedAccountId}`
          : `store-account-${store.id}-${store.country}-${store.currency}`,
      },
    );
    accountId = await claimStripeAccount(
      await getDb(),
      store,
      account.id,
      closedAccountId,
    );
    if (!accountId) throw new Error("Could not link the Stripe account.");
    expireTag(cacheTags.store(store.id));
  }

  const session = await stripe.accountSessions.create({
    account: accountId,
    components: accountSessionComponents,
  });
  return Response.json({ clientSecret: session.client_secret });
}
