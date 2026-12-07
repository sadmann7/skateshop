import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import { countOwnerStores, maxStoresPerOwner } from "@skateshop/db/dashboard";
import { Button } from "@skateshop/ui/components/button";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { locales } from "@/lib/locales";
import { storeCountries } from "@/lib/new-store";
import { getRootDomain } from "@/lib/tenancy";

import { CreateStoreForm } from "./create-store-form";

export const metadata: Metadata = { title: "New store" };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

export default function NewStorePage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-1.5">
        <nav
          aria-label="Breadcrumb"
          className="text-[0.8125rem] leading-4.5 text-muted-foreground"
        >
          <Link
            href="/dashboard"
            className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Your stores
          </Link>
          <span aria-hidden="true" className="px-1.5">
            /
          </span>
        </nav>
        <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
          New store
        </h1>
        <p className="text-sm leading-4.5 text-muted-foreground">
          You can connect Stripe and add products once the store exists.
        </p>
      </div>
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="h-96 max-w-lg rounded-xl bg-muted motion-safe:animate-pulse"
          />
        }
      >
        <NewStoreForm />
      </Suspense>
    </main>
  );
}

async function NewStoreForm() {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const hasStoreLimit =
    (await countOwnerStores(await getDb(), userId)) >= maxStoresPerOwner;
  const countries = storeCountries
    .map((country) => ({
      value: country.code,
      label: `${countryNames.of(country.code.toUpperCase()) ?? country.code} (${country.currency.toUpperCase()})`,
      currency: country.currency.toUpperCase(),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const languages = locales.map((locale) => ({
    value: locale,
    label: languageNames.of(locale) ?? locale,
    nativeLabel:
      new Intl.DisplayNames([locale], { type: "language" }).of(locale) ??
      locale,
  }));

  return hasStoreLimit ? (
    <div className="flex max-w-lg flex-col items-start gap-4 rounded-xl border border-dashed p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm leading-4.5 font-medium">
          You've reached the store limit
        </h2>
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
  );
}
