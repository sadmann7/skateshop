import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import { countOwnerStores, maxStoresPerOwner } from "@skateshop/db/dashboard";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getLanguageName } from "@/lib/format";
import { locales } from "@/lib/locales";
import { maxStoreNameLength, storeCountries } from "@/lib/new-store";
import { getRootDomain } from "@/lib/tenancy";

import { CreateStoreForm } from "./create-store-form";

export const metadata: Metadata = { title: "New store" };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

export default function NewStorePage({
  searchParams,
}: PageProps<"/dashboard/new">) {
  return (
    <Main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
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
          <div aria-busy="true">
            <div
              aria-hidden="true"
              className="grid gap-10 lg:grid-cols-[minmax(0,32rem)_16rem] lg:gap-16"
            >
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <div className="h-4.5 w-22 rounded-sm bg-muted motion-safe:animate-pulse" />
                  <div className="h-9 w-full rounded-lg bg-muted motion-safe:animate-pulse" />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="h-4.5 w-22 rounded-sm bg-muted motion-safe:animate-pulse" />
                  <div className="h-9 w-full rounded-lg bg-muted motion-safe:animate-pulse" />
                  <div className="flex flex-col">
                    <div className="flex h-5 items-center">
                      <div className="h-3.5 w-72 max-w-full rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                    <div className="flex h-5 items-center sm:hidden">
                      <div className="h-3.5 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="h-4.5 w-18 rounded-sm bg-muted motion-safe:animate-pulse" />
                  <div className="h-9 w-full rounded-lg bg-muted motion-safe:animate-pulse" />
                  <div className="flex flex-col">
                    <div className="flex h-5 items-center">
                      <div className="h-3.5 w-80 max-w-full rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                    <div className="flex h-5 items-center sm:hidden">
                      <div className="h-3.5 w-36 rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5">
                  <div className="h-4.5 w-22 rounded-sm bg-muted motion-safe:animate-pulse" />
                  {Array.from({ length: locales.length }).map((_, index) => (
                    <div key={index} className="flex h-5 items-center gap-3">
                      <div className="size-4 rounded-xs bg-muted motion-safe:animate-pulse" />
                      <div className="h-3.5 w-28 rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="h-4.5 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
                  <div className="h-9 w-full rounded-lg bg-muted motion-safe:animate-pulse" />
                  <div className="flex flex-col">
                    <div className="flex h-5 items-center">
                      <div className="h-3.5 w-76 max-w-full rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                    <div className="flex h-5 items-center sm:hidden">
                      <div className="h-3.5 w-28 rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                  </div>
                </div>
                <div className="h-9 w-28 rounded-lg bg-muted motion-safe:animate-pulse" />
              </div>
              <aside className="border-t border-border pt-6 lg:self-start lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
                <dl className="flex flex-col gap-5">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="flex flex-col gap-1.5">
                      <div className="h-4 w-20 rounded-sm bg-muted motion-safe:animate-pulse" />
                      <div className="h-4.5 w-36 rounded-sm bg-muted motion-safe:animate-pulse" />
                    </div>
                  ))}
                </dl>
              </aside>
            </div>
          </div>
        }
      >
        <NewStoreForm searchParams={searchParams} />
      </Suspense>
    </Main>
  );
}

async function NewStoreForm({
  searchParams,
}: Pick<PageProps<"/dashboard/new">, "searchParams">) {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const { name } = await searchParams;
  const suggestedName =
    typeof name === "string" ? name.trim().slice(0, maxStoreNameLength) : "";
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
    nativeLabel: getLanguageName(locale) ?? locale,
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
      suggestedName={suggestedName}
    />
  );
}
