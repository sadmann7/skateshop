import { getStripe, isStripeLiveMode } from "@/lib/stripe";
import { getStripeTaxStatus, type StripeTaxStatus } from "@/lib/tax";

export function getStripeTaxDashboardUrl() {
  return isStripeLiveMode()
    ? "https://dashboard.stripe.com/tax/registrations"
    : "https://dashboard.stripe.com/test/tax/registrations";
}

export async function loadStripeTaxStatus(
  stripeAccountId: string,
): Promise<StripeTaxStatus> {
  const stripe = getStripe();
  const options = { stripeAccount: stripeAccountId };
  try {
    const [settings, registrations] = await Promise.all([
      stripe.tax.settings.retrieve({}, options),
      stripe.tax.registrations.list({ status: "active", limit: 1 }, options),
    ]);
    return getStripeTaxStatus(settings, registrations.data.length);
  } catch (error) {
    console.error("Could not read a store's Stripe Tax setup", error);
    return "unknown";
  }
}
