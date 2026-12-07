import type Stripe from "stripe";

type Account = Pick<Stripe.V2.Core.Account, "closed" | "configuration">;

/** Whether a Stripe account can take card payments, the state `can_accept_payments` follows. */
export function canAccountAcceptPayments(account: Account) {
  return (
    !account.closed &&
    account.configuration?.merchant?.capabilities?.card_payments?.status ===
      "active"
  );
}

/** The expansions `canAccountAcceptPayments` reads when retrieving an account. */
export const accountIncludes: Stripe.V2.Core.AccountRetrieveParams["include"] =
  ["configuration.merchant"];

/** Whether a Stripe secret or restricted key moves real money. */
export function isLiveStripeKey(key: string | undefined) {
  return /^(sk|rk)_live_/.test(key ?? "");
}
