import type Stripe from "stripe";

type Account = Stripe.V2.Core.Account;

export function canAccountAcceptPayments(account: Account) {
  return (
    !account.closed &&
    account.configuration?.merchant?.capabilities?.card_payments?.status ===
      "active"
  );
}

export function getAccountCreateParams(store: {
  name: string;
  country: string;
  currency: string;
  contactEmail: string | null;
}): Stripe.V2.Core.AccountCreateParams {
  return {
    display_name: store.name,
    ...(store.contactEmail ? { contact_email: store.contactEmail } : {}),
    dashboard: "full",
    identity: { country: store.country },
    configuration: {
      merchant: { capabilities: { card_payments: { requested: true } } },
    },
    defaults: {
      currency: store.currency,
      responsibilities: {
        fees_collector: "stripe",
        losses_collector: "stripe",
      },
    },
    include: ["configuration.merchant"],
  };
}

export const accountIncludes: Stripe.V2.Core.AccountRetrieveParams["include"] =
  ["configuration.merchant"];

export const accountSessionComponents: Stripe.AccountSessionCreateParams.Components =
  {
    account_onboarding: { enabled: true },
    account_management: { enabled: true },
    notification_banner: { enabled: true },
  };

export function getAccountId(notification: { type: string }) {
  const isAccountEvent =
    notification.type.startsWith("v2.core.account.") ||
    notification.type.startsWith("v2.core.account[");
  if (!isAccountEvent || !("related_object" in notification)) return null;

  const relatedObject = notification.related_object;
  return relatedObject &&
    typeof relatedObject === "object" &&
    "id" in relatedObject &&
    typeof relatedObject.id === "string"
    ? relatedObject.id
    : null;
}
