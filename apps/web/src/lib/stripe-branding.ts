import { sharesStripeAccount } from "@skateshop/db/discounts";

import { isGoneStripeError } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import {
  getReceiptBrandingStatus,
  isPlatformColor,
  type ReceiptBrandingCopy,
  type ReceiptBrandingStatus,
} from "@/lib/receipt-branding";
import { getStripe } from "@/lib/stripe";

interface BrandedStore {
  id: string;
  logo: string | null;
  accentColor: string | null;
  stripeAccountId: string | null;
}

const logoTypes = new Set(["image/png", "image/jpeg"]);

// Stripe copies the platform's icon and colors onto every new account. The copied icon is a platform file the account can't read.
async function isAccountFile(stripeAccountId: string, fileId: string) {
  try {
    await getStripe().files.retrieve(
      fileId,
      {},
      { stripeAccount: stripeAccountId },
    );
    return true;
  } catch (error) {
    if (isGoneStripeError(error)) return false;
    throw error;
  }
}

async function loadOwnerBranding(stripeAccountId: string) {
  const stripe = getStripe();
  const [account, platform] = await Promise.all([
    stripe.v2.core.accounts.retrieve(stripeAccountId, {
      include: ["configuration.merchant"],
    }),
    stripe.accounts.retrieveCurrent(),
  ]);
  const branding = account.configuration?.merchant?.branding;
  const images = [branding?.logo, branding?.icon].filter((id): id is string =>
    Boolean(id),
  );
  const imageOwners = await Promise.all(
    images.map((id) => isAccountFile(stripeAccountId, id)),
  );
  return {
    hasImage: imageOwners.some(Boolean),
    hasPrimaryColor: !isPlatformColor(
      branding?.primary_color,
      platform.settings?.branding?.primary_color,
    ),
  };
}

export async function loadReceiptBrandingStatus(
  store: BrandedStore,
): Promise<ReceiptBrandingStatus> {
  const { stripeAccountId } = store;
  if (!stripeAccountId) return { status: "noAccount" };
  if (
    await sharesStripeAccount(await getDb(), { id: store.id, stripeAccountId })
  ) {
    return { status: "shared" };
  }
  try {
    return getReceiptBrandingStatus(
      store,
      await loadOwnerBranding(stripeAccountId),
    );
  } catch (error) {
    console.error("Could not read a store's Stripe branding", error);
    return { status: "unknown" };
  }
}

async function uploadLogo(stripeAccountId: string, logoUrl: string) {
  const response = await fetch(logoUrl);
  const type = response.headers.get("content-type")?.split(";")[0] ?? "";
  if (!response.ok || !logoTypes.has(type)) {
    throw new Error(`Could not download the store logo (${response.status})`);
  }
  const file = await getStripe().files.create(
    {
      purpose: "business_logo",
      file: {
        data: Buffer.from(await response.arrayBuffer()),
        name: type === "image/png" ? "logo.png" : "logo.jpg",
        type,
      },
    },
    { stripeAccount: stripeAccountId },
  );
  return file.id;
}

export async function copyReceiptBranding(
  stripeAccountId: string,
  copy: ReceiptBrandingCopy,
) {
  const logo = copy.logo ? await uploadLogo(stripeAccountId, copy.logo) : null;
  await getStripe().v2.core.accounts.update(stripeAccountId, {
    configuration: {
      merchant: {
        branding: {
          ...(logo ? { logo } : {}),
          ...(copy.primaryColor ? { primary_color: copy.primaryColor } : {}),
        },
      },
    },
  });
}
