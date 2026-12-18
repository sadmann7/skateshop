import type { Metadata } from "next";

import {
  listMissingStoreTranslations,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { canStoreRole } from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { ArrowUpRightIcon } from "lucide-react";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getLanguageName } from "@/lib/format";
import { locales } from "@/lib/locales";
import { storeCountries } from "@/lib/new-store";

import { PageHeader } from "../../page-header";
import { Skeleton } from "../../skeleton";
import { updateStoreSettingsAction } from "../actions";
import { ArchiveStore } from "../archive-store";
import { GeneralSettings } from "../general-settings";
import { LegacySettingsHash } from "../legacy-settings-hash";
import { SettingsSaveForm } from "../settings-save-form";
import { SettingsSectionSkeleton } from "../settings-skeleton";
import { getStoreHost } from "../store-host";

export const metadata: Metadata = { title: "General settings" };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

type GeneralParams = PageProps<"/dashboard/[slug]/settings/general">["params"];

export default function GeneralSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/general">) {
  return (
    <>
      <PageHeader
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
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <SettingsSectionSkeleton bodyHeight="h-72 sm:h-64" />
            <SettingsSectionSkeleton bodyHeight="h-56" />
            <SettingsSectionSkeleton bodyHeight="h-24" />
          </div>
        }
      >
        <General params={params} />
      </Suspense>
      <LegacySettingsHash />
    </>
  );
}

async function StoreHost({ params }: { params: GeneralParams }) {
  const { slug } = await params;
  const { storeHost } = await getStoreHost(slug);
  return storeHost;
}

async function ViewStoreButton({ params }: { params: GeneralParams }) {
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

async function General({ params }: { params: GeneralParams }) {
  const { slug } = await params;
  const { store, storeUrl, storeHost } = await getStoreHost(slug);
  const missingTranslations = await listMissingStoreTranslations(
    await getDb(),
    { id: store.id, defaultLocale: store.defaultLocale, locales },
  );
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
    <SettingsSaveForm
      id="general-settings-form"
      action={updateStoreSettingsAction.bind(null, store.slug)}
      after={
        canStoreRole(store.role, "archive") ? (
          <ArchiveStore
            storeSlug={store.slug}
            storeName={store.name}
            storeHost={storeHost}
            maxStores={maxStoresPerOwner}
          />
        ) : null
      }
    >
      <GeneralSettings
        storeSlug={store.slug}
        canManageDomain={canStoreRole(store.role, "domain")}
        storeUrl={storeUrl}
        storeHost={storeHost}
        countryLabel={countryLabel}
        isCountryLocked={store.stripeAccountId !== null}
        countries={countries}
        languages={languages}
        missingTranslations={missingTranslations}
        initialValues={{
          name: store.name,
          description: store.description ?? "",
          country: store.country,
          locales: store.locales,
          defaultLocale: store.defaultLocale,
        }}
      />
    </SettingsSaveForm>
  );
}
