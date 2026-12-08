import type { Metadata } from "next";

import {
  listMissingStoreTranslations,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { isLocale, locales } from "@/lib/locales";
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
import { DomainSettings } from "./domain-settings";
import { EmailAlerts } from "./email-alerts";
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
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 [:root:has(&)]:scroll-pb-28">
      <PageHeader
        title="Settings"
        description={
          <>
            Changes show on{" "}
            <Suspense
              fallback={
                <Skeleton className="inline-block h-3.5 w-32 align-middle" />
              }
            >
              <StoreHost params={params} />
            </Suspense>{" "}
            as soon as you save.
          </>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <StoreSettings params={params} />
      </Suspense>
    </main>
  );
}

async function getStoreHost(slug: string) {
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  return { store, storeUrl, storeHost: storeUrl.replace(/^https?:\/\//, "") };
}

async function StoreHost({ params }: { params: SettingsParams }) {
  const { slug } = await params;
  const { storeHost } = await getStoreHost(slug);
  return storeHost;
}

async function StoreSettings({ params }: { params: SettingsParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [{ storeUrl, storeHost }, missingTranslations] = await Promise.all([
    getStoreHost(slug),
    listMissingStoreTranslations(db, {
      id: store.id,
      defaultLocale: store.defaultLocale,
      locales,
    }),
  ]);
  const countryLabel = `${countryNames.of(store.country.toUpperCase()) ?? store.country.toUpperCase()} · ${store.currency.toUpperCase()}`;

  const countries = storeCountries
    .map((country) => ({
      value: country.code,
      label: `${countryNames.of(country.code.toUpperCase()) ?? country.code} (${country.currency.toUpperCase()})`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const languages = locales.map((locale) => {
    const rawNative =
      new Intl.DisplayNames([locale], { type: "language" }).of(locale) ??
      locale;
    return {
      value: locale,
      label: languageNames.of(locale) ?? locale,
      nativeLabel:
        rawNative.charAt(0).toLocaleUpperCase(locale) + rawNative.slice(1),
    };
  });

  const storeLocales = store.locales.filter(isLocale);
  const defaultLocale = isLocale(store.defaultLocale)
    ? store.defaultLocale
    : (storeLocales[0] ?? "en");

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
        <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
          <StoreDomain store={store} />
        </Suspense>
      }
      appearance={
        <StoreAppearanceForm
          store={{
            slug: store.slug,
            name: store.name,
            description: store.description,
            defaultLocale,
            locales: storeLocales.length > 0 ? storeLocales : [defaultLocale],
            logo: store.logo,
            accentColor: store.accentColor,
            coverImage: store.coverImage,
            coverHeadline: store.coverHeadline,
            coverTagline: store.coverTagline,
          }}
          displayHost={storeHost}
          storeUrl={storeUrl}
        />
      }
      receipts={
        <Suspense fallback={<Skeleton className="h-32 rounded-xl" />}>
          <ReceiptSettings store={store} />
        </Suspense>
      }
      tax={
        <Suspense fallback={<Skeleton className="h-60 rounded-xl" />}>
          <TaxSettings store={store} />
        </Suspense>
      }
      emails={
        <EmailAlerts
          slug={store.slug}
          canRemind={store.country === "us"}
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
  return <DomainSettings storeSlug={store.slug} initialStatus={status} />;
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
