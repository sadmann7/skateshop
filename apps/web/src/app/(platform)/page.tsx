import { Show } from "@clerk/nextjs";
import { Button, buttonVariants } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { BrowserFrame } from "@/components/landing/browser-frame";
import { DashboardPreview } from "@/components/landing/dashboard-preview";
import {
  kickflipPreview,
  rayoPreviews,
} from "@/components/landing/demo-stores";
import { LandingFooter } from "@/components/landing/landing-footer";
import {
  githubUrl,
  LandingHeader,
  lightPillClassName,
  pillClassName,
} from "@/components/landing/landing-header";
import {
  PayoutPreview,
  StockPreview,
} from "@/components/landing/money-previews";
import { StoreLink } from "@/components/landing/store-link";
import { StorePreview } from "@/components/landing/store-preview";
import { demoStoreSlug } from "@/lib/site";
import { getRootDomain } from "@/lib/tenancy";

const stack = [
  { name: "Next.js", detail: "Stores, dashboard and this page in one app" },
  { name: "Postgres and Drizzle", detail: "Every row scoped to its store" },
  { name: "Stripe Connect", detail: "One Stripe account per store" },
  { name: "Clerk", detail: "Sign-in for sellers, guest checkout for buyers" },
];

function getDisplayDomain() {
  const rootDomain = getRootDomain();
  return rootDomain === "localhost" ? "skateshop.dev" : rootDomain;
}

function SectionHeading({
  id,
  lead,
  rest,
}: {
  id: string;
  lead: string;
  rest: string;
}) {
  return (
    <h2
      id={id}
      className="max-w-205 text-[26px]/8 font-[450] tracking-[-0.04em] text-pretty sm:text-[40px]/11 sm:tracking-tighter"
    >
      {lead} <span className="text-muted-foreground">{rest}</span>
    </h2>
  );
}

function OpenStoreButton({ className }: { className?: string }) {
  return (
    <>
      <Show when="signed-out">
        <Button
          size="lg"
          className={cn(pillClassName, className)}
          render={<Link href="/sign-up" />}
        >
          Open a store
        </Button>
      </Show>
      <Show when="signed-in">
        <Button
          size="lg"
          className={cn(pillClassName, className)}
          render={<Link href="/dashboard" />}
        >
          Go to your stores
        </Button>
      </Show>
    </>
  );
}

export default function Page() {
  const domain = getDisplayDomain();

  return (
    <>
      <LandingHeader />
      <main className="overflow-x-clip">
        <section
          aria-labelledby="hero-heading"
          className="mx-auto max-w-300 px-4 pt-16 sm:px-6 sm:pt-28"
        >
          <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="flex flex-col gap-7 lg:col-span-7">
              <h1
                id="hero-heading"
                className="text-[48px]/[48px] font-normal tracking-[-0.06em] text-balance sm:text-[72px]/[72px]"
              >
                A store of your own.
              </h1>
              <div className="flex flex-wrap gap-3">
                <OpenStoreButton />
                <StoreLink
                  slug={demoStoreSlug}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                    pillClassName,
                    lightPillClassName,
                  )}
                >
                  See a demo store
                </StoreLink>
              </div>
            </div>
            <ul className="flex flex-col gap-2 text-base/6 font-[450] tracking-[-0.02em] lg:col-span-4 lg:col-start-9 lg:pb-1">
              <li>On its own address</li>
              <li>In the languages its buyers read</li>
              <li>Paid into its own Stripe account</li>
            </ul>
          </div>
          <div className="relative mt-14 sm:mt-20">
            <div
              aria-hidden="true"
              className="absolute inset-x-[-10%] -top-24 bottom-0 -z-10 bg-[radial-gradient(closest-side,var(--card),transparent)] dark:bg-[radial-gradient(closest-side,rgb(255_255_255/4%),transparent)]"
            />
            <BrowserFrame
              address={`kickflip.${domain}`}
              label="Kickflip Supply, a demo store on its own subdomain, selling decks, wheels and hardware in US dollars."
            >
              <StorePreview
                store={kickflipPreview}
                imageSizes="(min-width: 1200px) 270px, (min-width: 640px) 24vw, 45vw"
                isAboveFold
              />
            </BrowserFrame>
          </div>
        </section>

        <section
          aria-labelledby="languages-heading"
          className="mx-auto flex max-w-300 flex-col gap-10 px-4 pt-28 sm:gap-14 sm:px-6 sm:pt-40"
        >
          <SectionHeading
            id="languages-heading"
            lead="Buyers read the store in their language."
            rest="English, Spanish, German and Arabic, with right-to-left layouts that mirror the whole page."
          />
          <div className="grid gap-6 md:grid-cols-2">
            {rayoPreviews.map((store) => (
              <BrowserFrame
                key={store.locale}
                address={
                  store.locale === "ar" ? `rayo.${domain}` : `rayo.${domain}/en`
                }
                label={
                  store.locale === "ar"
                    ? "Rayo Skate in Arabic, laid out right to left, with prices in dirhams."
                    : "The same Rayo Skate store in English, laid out left to right."
                }
              >
                <StorePreview
                  store={store}
                  imageSizes="(min-width: 1200px) 270px, (min-width: 768px) 22vw, 45vw"
                  className="[&_ul]:sm:grid-cols-2"
                />
              </BrowserFrame>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="money-heading"
          className="mx-auto flex max-w-300 flex-col gap-10 px-4 pt-28 sm:gap-14 sm:px-6 sm:pt-40"
        >
          <SectionHeading
            id="money-heading"
            lead="The money goes to the store."
            rest="Each store is its own Stripe account, so buyers pay the seller directly. Skateshop never holds it."
          />
          <div className="grid gap-x-6 gap-y-10 md:grid-cols-2 md:grid-rows-[1fr_auto]">
            <div className="row-span-2 grid grid-rows-subgrid gap-5">
              <PayoutPreview />
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Paid out by Stripe</h3>
                <p className="max-w-md text-sm text-soft-foreground">
                  Sellers sign up with Stripe inside the dashboard and see every
                  charge in their own Stripe account.
                </p>
              </div>
            </div>
            <div className="row-span-2 grid grid-rows-subgrid gap-5">
              <StockPreview />
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">
                  Stock that never oversells
                </h3>
                <p className="max-w-md text-sm text-soft-foreground">
                  Checkout holds the stock while the buyer pays and puts it back
                  if they don&apos;t, so the last deck sells once.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="dashboard-heading"
          className="mx-auto flex max-w-300 flex-col gap-10 px-4 pt-28 sm:gap-14 sm:px-6 sm:pt-40"
        >
          <SectionHeading
            id="dashboard-heading"
            lead="Run one store or several."
            rest="Sales, orders, stock and payouts, with a switcher between your stores."
          />
          <BrowserFrame
            address={`${domain}/dashboard/kickflip`}
            label="The Kickflip Supply dashboard: $1,284.50 in sales and 23 orders over 30 days, recent orders, and a sold-out size to restock."
          >
            <DashboardPreview />
          </BrowserFrame>
        </section>

        <section
          aria-labelledby="source-heading"
          className="mx-auto flex max-w-300 flex-col gap-10 px-4 pt-28 sm:gap-14 sm:px-6 sm:pt-40"
        >
          <SectionHeading
            id="source-heading"
            lead="Open source, MIT licensed."
            rest="Read every line, change what you need, and run it on your own Postgres and Stripe."
          />
          <div className="grid gap-10 lg:grid-cols-12">
            <dl className="grid gap-x-6 sm:grid-cols-2 lg:col-span-8">
              {stack.map((item) => (
                <div key={item.name} className="flex flex-col border-t py-4">
                  <dt className="text-sm font-medium">{item.name}</dt>
                  <dd className="text-sm text-soft-foreground">
                    {item.detail}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col items-start gap-4 lg:col-span-4">
              <pre className="w-full rounded-lg bg-card px-4 py-3 font-mono text-[13px]/5 break-all whitespace-pre-wrap shadow-edge">
                <code>git clone {githubUrl}.git</code>
              </pre>
              <Button
                variant="outline"
                size="lg"
                className={cn(pillClassName, lightPillClassName)}
                render={<a href={githubUrl} />}
              >
                View on GitHub
              </Button>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="start-heading"
          className="mx-auto flex max-w-300 flex-col items-start gap-8 px-4 py-28 sm:px-6 sm:py-40"
        >
          <h2
            id="start-heading"
            className="max-w-180 text-[40px]/[42px] font-normal tracking-[-0.06em] text-balance sm:text-[64px]/[64px]"
          >
            Pick an address. Open the store this afternoon.
          </h2>
          <div className="flex flex-wrap gap-3">
            <OpenStoreButton />
            <StoreLink
              slug="rayo"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                pillClassName,
                lightPillClassName,
              )}
            >
              See Rayo in Arabic
            </StoreLink>
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}
