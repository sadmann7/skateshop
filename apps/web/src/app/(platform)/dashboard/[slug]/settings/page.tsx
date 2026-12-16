import type { Metadata } from "next";

import {
  listMissingStoreTranslations,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { listStorePolicies } from "@skateshop/db/policies";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { ArrowUpRightIcon } from "lucide-react";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getDomains } from "@/lib/domains";
import { getLanguageName } from "@/lib/format";
import { locales } from "@/lib/locales";
import { storeCountries } from "@/lib/new-store";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStripeDashboardUrl } from "@/lib/payments";
import { checkStoreDomain } from "@/lib/store-domain";
import { loadReceiptBrandingStatus } from "@/lib/stripe-branding";
import {
  getStripeTaxDashboardUrl,
  loadStripeTaxStatus,
} from "@/lib/stripe-tax";
import { defaultTaxCode, getTaxBehavior } from "@/lib/tax";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { StoreAppearanceForm } from "./appearance-form";
import { CheckoutLimit } from "./checkout-limit";
import { DeveloperSettings } from "./developer-settings";
import { DomainSettings } from "./domain-settings";
import { EmailAlerts } from "./email-alerts";
import { PolicySettings } from "./policy-settings";
import { ReceiptBranding } from "./receipt-branding";
import { SettingsForm } from "./settings-form";
import { TaxForm } from "./tax-form";

export const metadata: Metadata = { title: "Settings" };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

type SettingsParams = PageProps<"/dashboard/[slug]/settings">["params"];

export default function StoreSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings">) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-8 [:root:has(&)]:scroll-pb-36">
      <PageHeader
        title="Settings"
        description={
          <>
            Changes show on{" "}
            <Suspense
              fallback={
                <Skeleton className="inline-block h-3.5 w-44 align-middle" />
              }
            >
              <StoreHost params={params} />
            </Suspense>{" "}
            as soon as you save.
          </>
        }
        actions={
          <Suspense fallback={<Skeleton className="h-8 w-28 rounded-lg" />}>
            <ViewStoreButton params={params} />
          </Suspense>
        }
      />
      <Suspense fallback={<StoreSettingsSkeleton />}>
        <StoreSettings params={params} />
      </Suspense>
    </Main>
  );
}

function SettingsSectionSkeleton({ bodyHeight }: { bodyHeight: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
        <div className="flex h-4.5 items-center">
          <Skeleton className="h-3.5 w-28" />
        </div>
        <div className="flex h-4.5 items-center">
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <div className="p-5">
        <Skeleton className={`w-full rounded-lg ${bodyHeight}`} />
      </div>
    </div>
  );
}

function StoreSettingsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0"
    >
      <div aria-hidden="true" className="flex min-w-0 flex-col gap-5 lg:pe-10">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-80 max-w-full" />
            </div>
          </div>
          <div className="flex flex-col gap-4.5 p-5">
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4.5 w-22" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4.5 w-24" />
              <Skeleton className="h-20 w-full rounded-lg" />
              <Skeleton className="h-4.5 w-76 max-w-full" />
            </div>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-24" />
            </div>
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-96 max-w-full" />
            </div>
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-32" />
            </div>
          </div>
          <ul className="divide-y divide-border">
            {Array.from({ length: locales.length }).map((_, index) => (
              <li
                key={index}
                className="flex h-15.5 items-center justify-between gap-4 px-5"
              >
                <div className="flex flex-col gap-1">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-3.5 w-16" />
                </div>
                <Skeleton className="h-5 w-9 rounded-full" />
              </li>
            ))}
          </ul>
          <div className="border-t border-border px-5 py-3">
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
        <SettingsSectionSkeleton bodyHeight="h-56 sm:h-40" />
        <SettingsSectionSkeleton bodyHeight="h-44 sm:h-28" />
        <SettingsSectionSkeleton bodyHeight="h-96 sm:h-69" />
        <SettingsSectionSkeleton bodyHeight="h-18 sm:h-6.5" />
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="flex h-4.5 items-center">
              <Skeleton className="h-3.5 w-80 max-w-full" />
            </div>
          </div>
          <ul className="divide-y divide-border">
            {Array.from({ length: 4 }).map((_, index) => (
              <li
                key={index}
                className="flex h-20 items-center justify-between gap-4 px-5 sm:h-16.5"
              >
                <div className="flex flex-col gap-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3.5 w-44" />
                </div>
                <Skeleton className="h-8 w-16 rounded-md" />
              </li>
            ))}
          </ul>
        </div>
        <SettingsSectionSkeleton bodyHeight="h-40 sm:h-28" />
        <SettingsSectionSkeleton bodyHeight="h-28 sm:h-20" />
      </div>
      <aside
        aria-hidden="true"
        className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
      >
        <dl className="flex flex-col gap-5">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex flex-col gap-1.5">
              <dt className="flex h-4 items-center">
                <Skeleton className="h-3 w-20" />
              </dt>
              <dd className="flex flex-col gap-1">
                <Skeleton className="h-4.5 w-36" />
                {index < 2 ? <Skeleton className="h-4 w-48" /> : null}
              </dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}

async function getStoreHost(slug: string) {
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  return { store, storeUrl, storeHost: storeUrl.replace(/^https?:\/\//, "") };
}

async function StoreHost({ params }: { params: SettingsParams }) {
  const { slug } = await params;
  const { storeHost } = await getStoreHost(slug);
  return storeHost;
}

async function ViewStoreButton({ params }: { params: SettingsParams }) {
  const { slug } = await params;
  const { storeUrl } = await getStoreHost(slug);
  return (
    <Button
      variant="outline"
      size="sm"
      render={<a href={storeUrl} target="_blank" rel="noreferrer" />}
    >
      View store
      <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
    </Button>
  );
}

async function StoreSettings({ params }: { params: SettingsParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [{ storeUrl, storeHost }, missingTranslations, policies] =
    await Promise.all([
      getStoreHost(slug),
      listMissingStoreTranslations(db, {
        id: store.id,
        defaultLocale: store.defaultLocale,
        locales,
      }),
      listStorePolicies(db, store.id, store.defaultLocale),
    ]);
  const countryLabel = `${countryNames.of(store.country.toUpperCase()) ?? store.country.toUpperCase()} · ${store.currency.toUpperCase()}`;

  const countries = storeCountries
    .map((country) => ({
      value: country.code,
      label: `${countryNames.of(country.code.toUpperCase()) ?? country.code} (${country.currency.toUpperCase()})`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const languages = locales.map((locale) => ({
    value: locale,
    label: languageNames.of(locale) ?? locale,
    nativeLabel: getLanguageName(locale) ?? locale,
  }));

  return (
    <SettingsForm
      storeSlug={store.slug}
      storeUrl={storeUrl}
      storeHost={storeHost}
      countryLabel={countryLabel}
      isCountryLocked={store.stripeAccountId !== null}
      maxStores={maxStoresPerOwner}
      countries={countries}
      languages={languages}
      missingTranslations={missingTranslations}
      domains={
        <Suspense
          fallback={<SettingsSectionSkeleton bodyHeight="h-40 sm:h-28" />}
        >
          <StoreDomain store={store} />
        </Suspense>
      }
      appearance={
        <StoreAppearanceForm
          store={{
            slug: store.slug,
            name: store.name,
            logo: store.logo,
            accentColor: store.accentColor,
          }}
          displayHost={storeHost}
        />
      }
      policies={<PolicySettings slug={store.slug} policies={policies} />}
      developers={<DeveloperSettings slug={store.slug} />}
      receipts={
        <Suspense
          fallback={<SettingsSectionSkeleton bodyHeight="h-18 sm:h-6.5" />}
        >
          <ReceiptSettings store={store} />
        </Suspense>
      }
      tax={
        <Suspense
          fallback={<SettingsSectionSkeleton bodyHeight="h-56 sm:h-40" />}
        >
          <TaxSettings store={store} />
        </Suspense>
      }
      checkout={<CheckoutLimit initialLimit={store.lineQuantityLimit} />}
      emails={
        <EmailAlerts
          initialValues={{
            hasAbandonedCartReminders: store.hasAbandonedCartReminders,
            lowStockThreshold: store.lowStockThreshold,
          }}
        />
      }
      initialValues={{
        name: store.name,
        description: store.description ?? "",
        country: store.country,
        locales: store.locales,
        defaultLocale: store.defaultLocale,
      }}
    />
  );
}

async function StoreDomain({ store }: { store: { id: string; slug: string } }) {
  const { status } = await checkStoreDomain(store, {});
  return (
    <DomainSettings
      storeSlug={store.slug}
      initialStatus={status}
      canUseApex={getDomains()?.capabilities.apexDomains ?? true}
    />
  );
}

async function ReceiptSettings({
  store,
}: {
  store: Awaited<ReturnType<typeof requireOwnerStore>>;
}) {
  return (
    <ReceiptBranding
      slug={store.slug}
      branding={await loadReceiptBrandingStatus(store)}
      stripeDashboardUrl={
        store.stripeAccountId
          ? getStripeDashboardUrl(store.stripeAccountId)
          : null
      }
    />
  );
}

async function TaxSettings({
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
