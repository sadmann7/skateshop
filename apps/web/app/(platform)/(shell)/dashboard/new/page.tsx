import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import { countOwnerStores, maxStoresPerOwner } from "@skateshop/db/dashboard";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";

import { getDb } from "@/lib/db";
import { locales } from "@/lib/locales";
import { storeCountries } from "@/lib/new-store";
import { getRootDomain } from "@/lib/tenancy";

import { CreateStoreForm } from "./create-store-form";

export const metadata: Metadata = { title: "New store" };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

export default async function NewStorePage() {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const hasStoreLimit =
    (await countOwnerStores(getDb(), userId)) >= maxStoresPerOwner;
  const countries = storeCountries
    .map((country) => ({
      value: country.code,
      label: `${countryNames.of(country.code.toUpperCase()) ?? country.code} (${country.currency.toUpperCase()})`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const languages = locales.map((locale) => ({
    value: locale,
    label: languageNames.of(locale) ?? locale,
    nativeLabel:
      new Intl.DisplayNames([locale], { type: "language" }).of(locale) ??
      locale,
  }));

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-col gap-2">
        <Link href="/dashboard" className="text-sm text-muted-foreground">
          Your stores
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">New store</h1>
        <p className="text-muted-foreground">
          You can connect Stripe and add products once the store exists.
        </p>
      </div>
      {hasStoreLimit ? (
        <div className="flex max-w-lg flex-col items-start gap-4 rounded-lg border border-dashed p-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-medium">You've reached the store limit</h2>
            <p className="text-sm text-muted-foreground">
              An account can own up to {maxStoresPerOwner} stores.
            </p>
          </div>
          <Button variant="outline" render={<Link href="/dashboard" />}>
            Back to your stores
          </Button>
        </div>
      ) : (
        <CreateStoreForm
          rootDomain={getRootDomain()}
          countries={countries}
          languages={languages}
        />
      )}
    </main>
  );
}
