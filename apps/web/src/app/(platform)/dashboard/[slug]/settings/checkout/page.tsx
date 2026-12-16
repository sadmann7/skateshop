import type { Metadata } from "next";

import { listStorePolicies } from "@skateshop/db/policies";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import {
  getStripeTaxDashboardUrl,
  loadStripeTaxStatus,
} from "@/lib/stripe-tax";
import { defaultTaxCode, getTaxBehavior } from "@/lib/tax";

import { PageHeader } from "../../page-header";
import { updateStorePreferencesAction } from "../actions";
import { CheckoutLimit } from "../checkout-limit";
import { PolicySettings } from "../policy-settings";
import { SettingsSaveForm } from "../settings-save-form";
import { SettingsSectionSkeleton } from "../settings-skeleton";
import { TaxForm } from "../tax-form";

export const metadata: Metadata = { title: "Checkout settings" };

type CheckoutParams =
  PageProps<"/dashboard/[slug]/settings/checkout">["params"];

export default function CheckoutSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/checkout">) {
  return (
    <>
      <PageHeader
        level={2}
        isTitleHidden
        title="Checkout"
        description="Tax, how much one order can hold, and the policies buyers agree to."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <SettingsSectionSkeleton bodyHeight="h-56 sm:h-40" />
            <SettingsSectionSkeleton bodyHeight="h-24" />
            <SettingsSectionSkeleton bodyHeight="h-72" />
          </div>
        }
      >
        <Checkout params={params} />
      </Suspense>
    </>
  );
}

async function Checkout({ params }: { params: CheckoutParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const policies = await listStorePolicies(
    await getDb(),
    store.id,
    store.defaultLocale,
  );

  return (
    <SettingsSaveForm
      id="checkout-settings-form"
      action={updateStorePreferencesAction.bind(null, store.slug)}
      after={<PolicySettings slug={store.slug} policies={policies} />}
    >
      <Suspense
        fallback={<SettingsSectionSkeleton bodyHeight="h-56 sm:h-40" />}
      >
        <Tax store={store} />
      </Suspense>
      <CheckoutLimit initialLimit={store.lineQuantityLimit} />
    </SettingsSaveForm>
  );
}

async function Tax({
  store,
}: {
  store: Awaited<ReturnType<typeof requireOwnerStore>>;
}) {
  const status = store.stripeAccountId
    ? await loadStripeTaxStatus(store.stripeAccountId)
    : "noAccount";

  return (
    <TaxForm
      slug={store.slug}
      status={status}
      stripeTaxUrl={getStripeTaxDashboardUrl()}
      isTaxIncluded={getTaxBehavior(store.currency) === "inclusive"}
      initialValues={{
        isTaxEnabled: store.isTaxEnabled,
        taxCode: store.taxCode ?? defaultTaxCode,
      }}
    />
  );
}
