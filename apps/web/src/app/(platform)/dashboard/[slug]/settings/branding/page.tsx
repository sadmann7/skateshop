import type { Metadata } from "next";

import { canStoreRole } from "@skateshop/db/store-roles";
import { Suspense } from "react";

import { getStripeDashboardUrl } from "@/lib/payments";
import { getStoreBaseColor } from "@/lib/store-branding";
import { loadReceiptBrandingStatus } from "@/lib/stripe-branding";

import { StoreAppearanceForm } from "../appearance-form";
import { ReceiptBranding } from "../receipt-branding";
import { SettingsHeader } from "../settings-header";
import { SettingsSectionSkeleton } from "../settings-skeleton";
import { getStoreHost } from "../store-host";

export const metadata: Metadata = { title: "Branding settings" };

type BrandingParams =
  PageProps<"/dashboard/[slug]/settings/branding">["params"];

export default function BrandingSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/branding">) {
  return (
    <>
      <SettingsHeader description="How the store, its checkout and its receipts look." />
      <Suspense
        fallback={
          <SettingsSectionSkeleton bodyHeight="h-71.5 sm:h-56.5 lg:h-52.25" />
        }
      >
        <Appearance params={params} />
      </Suspense>
      <Suspense
        fallback={<SettingsSectionSkeleton bodyHeight="h-18 sm:h-6.5" />}
      >
        <Receipts params={params} />
      </Suspense>
    </>
  );
}

async function Appearance({ params }: { params: BrandingParams }) {
  const { slug } = await params;
  const { store, storeHost } = await getStoreHost(slug);
  return (
    <StoreAppearanceForm
      store={{
        slug: store.slug,
        name: store.name,
        logo: store.logo,
        accentColor: getStoreBaseColor(store.accentColor)
          ? null
          : store.accentColor,
      }}
      displayHost={storeHost}
    />
  );
}

async function Receipts({ params }: { params: BrandingParams }) {
  const { slug } = await params;
  const { store } = await getStoreHost(slug);
  return (
    <ReceiptBranding
      slug={store.slug}
      canManagePayments={canStoreRole(store.role, "payments")}
      branding={await loadReceiptBrandingStatus(store)}
      stripeDashboardUrl={
        store.stripeAccountId
          ? getStripeDashboardUrl(store.stripeAccountId)
          : null
      }
    />
  );
}
