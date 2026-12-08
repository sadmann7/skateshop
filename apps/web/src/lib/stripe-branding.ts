import { sharesStripeAccount } from "@skateshop/db/discounts";
import { cacheLife } from "next/cache";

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
const checkoutLogoDeadlineMs = 3000;

// Stripe copies the platform's icon and colors onto every new account. The copied icon is a platform file the account can't read, unlike one the owner uploads.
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
  return {
    hasImage: Boolean(
      branding?.logo ||
      (branding?.icon && (await isAccountFile(stripeAccountId, branding.icon))),
    ),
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

async function uploadLogo(
  logoUrl: string,
  name: string,
  stripeAccount?: string,
) {
  const response = await fetch(logoUrl, { signal: AbortSignal.timeout(5000) });
  const type = response.headers.get("content-type")?.split(";")[0] ?? "";
  if (!response.ok || !logoTypes.has(type)) {
    throw new Error(`Could not download the store logo (${response.status})`);
  }
  const file = await getStripe().files.create(
    {
      purpose: "business_logo",
      file: {
        data: Buffer.from(await response.arrayBuffer()),
        name: `${name}.${type === "image/png" ? "png" : "jpg"}`,
        type,
      },
    },
    stripeAccount ? { stripeAccount } : {},
  );
  return file.id;
}

function getLogoKey(logoUrl: string) {
  return new URL(logoUrl).pathname.split("/").pop() || "logo";
}

// Stripe only takes logo URLs whose path ends in an image extension, which Uploadthing URLs never do, so Checkout gets the logo as a file on the store's account, named after its Uploadthing key.
async function getCheckoutLogoFile(stripeAccountId: string, logoUrl: string) {
  "use cache";
  cacheLife("max");

  const key = getLogoKey(logoUrl);
  const files = await getStripe().files.list(
    { purpose: "business_logo", limit: 100 },
    { stripeAccount: stripeAccountId },
  );
  const names = new Set([`${key}.png`, `${key}.jpg`]);
  const existing = files.data.find(
    (file) => file.filename && names.has(file.filename),
  );
  return existing?.id ?? uploadLogo(logoUrl, key, stripeAccountId);
}

export async function prepareCheckoutLogo(
  stripeAccountId: string,
  logoUrl: string,
) {
  try {
    await getCheckoutLogoFile(stripeAccountId, logoUrl);
  } catch (error) {
    console.error("Could not upload a store logo to Stripe", error);
  }
}

export async function loadCheckoutLogoFile(
  stripeAccountId: string,
  logoUrl: string | null,
) {
  if (!logoUrl || !URL.canParse(logoUrl)) return null;
  if (new URL(logoUrl).protocol !== "https:") return null;
  const upload = getCheckoutLogoFile(stripeAccountId, logoUrl).catch(
    (error: unknown) => {
      console.error("Could not upload a store logo to Stripe", error);
      return null;
    },
  );
  // The logo is optional, so a slow upload never holds up the buyer.
  return Promise.race([
    upload,
    new Promise<null>((resolve) => {
      setTimeout(resolve, checkoutLogoDeadlineMs, null);
    }),
  ]);
}

export async function copyReceiptBranding(
  stripeAccountId: string,
  copy: ReceiptBrandingCopy,
) {
  // Account branding only takes files the platform uploaded.
  const logo = copy.logo
    ? await uploadLogo(copy.logo, getLogoKey(copy.logo))
    : null;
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
