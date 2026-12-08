import { Show } from "@clerk/nextjs";
import { Button, buttonVariants } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { BrowserFrame } from "@/components/landing/browser-frame";
import { DashboardPreview } from "@/components/landing/dashboard-preview";
import { kickflipPreview } from "@/components/landing/demo-stores";
import {
  AddressPreview,
  CheckoutPreview,
  LanguagePreview,
} from "@/components/landing/feature-previews";
import { HeroDeck } from "@/components/landing/hero-deck";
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

const builtOn = [
  "Next.js",
  "Postgres",
  "Drizzle",
  "Stripe Connect",
  "Clerk",
  "Tailwind CSS",
];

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

function FeatureCell({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8 border-b bg-background p-6 last:border-b-0 sm:p-8 md:border-e md:border-b-0 md:last:border-e-0">
      <p className="text-base/6 font-[450] tracking-[-0.02em] text-pretty">
        {title} <span className="text-muted-foreground">{detail}</span>
      </p>
      <div className="mt-auto">{children}</div>
    </div>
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
          className="mx-auto grid max-w-300 items-center gap-y-10 px-4 pt-12 sm:px-6 sm:pt-20 lg:min-h-150 lg:grid-cols-[1fr_auto_1fr] lg:pt-0"
        >
          <div className="flex flex-col gap-6">
            <h1
              id="hero-heading"
              className="text-[48px]/[48px] font-normal tracking-[-0.06em] text-balance sm:text-[64px]/[64px]"
            >
              A store of
              <br />
              your own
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
          <HeroDeck className="order-first h-56 w-full sm:h-72 lg:order-0 lg:h-90 lg:w-90" />
          <ul className="flex flex-col gap-2 text-base/6 font-[450] tracking-[-0.02em] lg:ps-16">
            <li>On its own address</li>
            <li>In the languages its buyers read</li>
            <li>Paid into its own Stripe account</li>
          </ul>
        </section>

        <section
          aria-label="Built on"
          className="mx-auto max-w-300 px-4 pt-16 sm:px-6 lg:pt-8"
        >
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 text-lg font-medium tracking-[-0.03em] text-muted-foreground sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-10 sm:gap-y-4 sm:text-xl">
            {builtOn.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="storefront-heading"
          className="mx-auto flex max-w-300 flex-col gap-10 px-4 pt-28 sm:gap-14 sm:px-6 sm:pt-40"
        >
          <SectionHeading
            id="storefront-heading"
            lead="A storefront that is ready to sell."
            rest="Pick a colour and a headline, add products, and share the address. Buyers check out without an account."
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
          <div className="grid overflow-hidden rounded-xl shadow-edge md:grid-cols-3">
            <FeatureCell
              title="Its own address."
              detail="Every store gets a subdomain, and nothing on it says skateshop."
            >
              <AddressPreview domain={domain} />
            </FeatureCell>
            <FeatureCell
              title="Four languages."
              detail="Sellers write each product once per language, and Arabic mirrors the whole page."
            >
              <LanguagePreview />
            </FeatureCell>
            <FeatureCell
              title="Guest checkout."
              detail="Buyers pay with Stripe Checkout and never make an account."
            >
              <CheckoutPreview />
            </FeatureCell>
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
              <pre className="w-full overflow-hidden rounded-lg bg-card px-4 py-3 font-mono text-[13px]/5 shadow-edge">
                <code>{`git clone \\\n  ${githubUrl}`}</code>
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
          className="mx-auto max-w-300 px-4 py-28 sm:px-6 sm:py-40"
        >
          <div className="flex flex-col items-start gap-8 rounded-2xl bg-card px-6 py-14 shadow-edge sm:items-center sm:px-10 sm:py-20 sm:text-center">
            <h2
              id="start-heading"
              className="max-w-180 text-[40px]/[42px] font-normal tracking-[-0.06em] text-balance sm:text-[56px]/[56px]"
            >
              Pick an address.{" "}
              <span className="text-muted-foreground">
                Open the store this afternoon.
              </span>
            </h2>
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
        </section>
      </main>
      <LandingFooter />
    </>
  );
}
