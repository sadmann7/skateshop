import "./landing.css";
import type { Viewport } from "next";

import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowRightIcon, LockIcon } from "lucide-react";

import { Capture } from "@/components/landing/capture";
import dashboardDark from "@/components/landing/captures/dashboard-dark.webp";
import dashboardLight from "@/components/landing/captures/dashboard-light.webp";
import heroStoreDark from "@/components/landing/captures/hero-store-dark.webp";
import heroStoreLight from "@/components/landing/captures/hero-store-light.webp";
import langArDark from "@/components/landing/captures/lang-ar-dark.webp";
import langArEnDark from "@/components/landing/captures/lang-ar-en-dark.webp";
import langArEnLight from "@/components/landing/captures/lang-ar-en-light.webp";
import langArLight from "@/components/landing/captures/lang-ar-light.webp";
import langEnDark from "@/components/landing/captures/lang-en-dark.webp";
import langEnLight from "@/components/landing/captures/lang-en-light.webp";
import langEsDark from "@/components/landing/captures/lang-es-dark.webp";
import langEsLight from "@/components/landing/captures/lang-es-light.webp";
import orderDark from "@/components/landing/captures/order-dark.webp";
import orderLight from "@/components/landing/captures/order-light.webp";
import paymentsDark from "@/components/landing/captures/payments-dark.webp";
import paymentsLight from "@/components/landing/captures/payments-light.webp";
import productDark from "@/components/landing/captures/product-dark.webp";
import productLight from "@/components/landing/captures/product-light.webp";
import shippingDark from "@/components/landing/captures/shipping-dark.webp";
import shippingLight from "@/components/landing/captures/shipping-light.webp";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { focusClassName, githubUrl } from "@/components/landing/landing-links";
import { LineCarriesColour } from "@/components/landing/line-carries-colour";
import { OpenStoreButton } from "@/components/landing/open-store-button";
import { StoreLink } from "@/components/landing/store-link";
import { StyleVideo } from "@/components/landing/style-video";
import { fontLanding, fontLandingMono } from "@/lib/landing-fonts";
import { demoStoreSlug } from "@/lib/site";
import { getRootDomain } from "@/lib/tenancy";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1814" },
  ],
};

const fontClassName = cn(fontLanding.variable, fontLandingMono.variable);

const headingClassName =
  "text-[1.875rem]/[1.1] tracking-[-0.03em] text-balance sm:text-5xl/[1.06]";

const leadClassName = "text-lg/7 text-pretty text-soft-foreground";

const frameClassName =
  "relative overflow-hidden rounded-xl bg-(--landing-app) shadow-edge";

const cardClassName =
  "flex flex-col overflow-hidden rounded-xl bg-card shadow-edge";

const productRows = [
  {
    term: "Variants",
    detail: "Every size or color has its own price, stock count and SKU.",
  },
  {
    term: "Languages",
    detail:
      "Write the name and description once per language. Empty fields show the default language.",
  },
  {
    term: "Import",
    detail:
      "Add or update products from a CSV file. Shopify's product export works as it is.",
  },
];

const stack = [
  { name: "Next.js", detail: "Stores, dashboard and this page in one app" },
  { name: "Postgres and Drizzle", detail: "Every row scoped to its store" },
  { name: "Stripe Connect", detail: "One Stripe account per store" },
  { name: "Clerk", detail: "Sign-in for sellers; buyers check out as guests" },
  { name: "Uploadthing", detail: "Product and store images" },
];

const languages = [
  {
    light: langEnLight,
    dark: langEnDark,
    alt: "Kickflip Supply's storefront in English.",
  },
  {
    light: langEsLight,
    dark: langEsDark,
    alt: "The same storefront in Spanish, with translated products and collections.",
  },
  {
    light: langArLight,
    dark: langArDark,
    alt: "Rayo Skate's storefront in Arabic, laid out right to left.",
  },
  {
    light: langArEnLight,
    dark: langArEnDark,
    alt: "The same Rayo Skate storefront in English, laid out left to right.",
  },
];

function getDisplayDomain() {
  const rootDomain = getRootDomain();
  return rootDomain === "localhost" ? "skateshop.dev" : rootDomain;
}

function SectionHead({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-block=""
      className="section-head grid gap-x-6 gap-y-4 pb-8 lg:grid-cols-12 xl:pb-12"
    >
      <h2 id={id} className={cn(headingClassName, "lg:col-span-6")}>
        {title}
      </h2>
      <p className={cn(leadClassName, "lg:col-span-6 lg:col-start-7")}>
        {children}
      </p>
    </div>
  );
}

export default function Page() {
  const domain = getDisplayDomain();

  return (
    <>
      <LandingHeader className={fontClassName} />
      <Main
        id="main-content"
        data-landing=""
        className={cn("landing overflow-x-clip", fontClassName)}
      >
        <section aria-labelledby="hero-heading" data-enter="" className="hero">
          <div className="wrap">
            <div className="hero-text grid flex-1 grid-rows-[auto_minmax(15rem,1fr)] gap-x-6 gap-y-8 lg:grid-cols-12 lg:grid-rows-1">
              <div className="hero__text flex flex-col lg:col-span-5">
                <h1
                  id="hero-heading"
                  className="text-[2.5rem]/[1.02] tracking-[-0.04em] text-balance sm:text-[3.25rem]/[1.02] xl:text-7xl/[1.02]"
                >
                  The open source store builder for small shops
                </h1>
                <p className="hero__lead mt-6 max-w-[42ch] text-[1.0625rem]/[1.5] text-pretty text-soft-foreground sm:text-xl/normal">
                  For any small shop; the skate gear is only the demo. Pick an
                  address, add products and take payment through your own Stripe
                  account. Storefronts come in English, Spanish, German and
                  Arabic.
                </p>
                <div className="btn-row mt-8 flex flex-col gap-3 sm:flex-row">
                  <OpenStoreButton />
                  <StoreLink
                    slug={demoStoreSlug}
                    className={cn(
                      "btn inline-flex h-12 items-center justify-center rounded-lg border border-input px-5 font-medium transition-[background-color,translate] hover:bg-secondary active:translate-y-px",
                      focusClassName,
                    )}
                  >
                    See a demo store
                  </StoreLink>
                </div>
                <dl className="hero__facts mt-auto hidden grid-cols-[auto_1fr] gap-x-8 pt-10 text-[15px]/6 lg:grid">
                  <div className="col-span-2 grid grid-cols-subgrid border-t py-3">
                    <dt className="text-muted-foreground">Address</dt>
                    <dd>
                      <span className="landing-mono text-sm" dir="ltr">
                        yourstore.{domain}
                      </span>
                      , or a domain you own
                    </dd>
                  </div>
                  <div className="col-span-2 grid grid-cols-subgrid border-t py-3">
                    <dt className="text-muted-foreground">Payments</dt>
                    <dd>Your own Stripe account</dd>
                  </div>
                  <div className="col-span-2 grid grid-cols-subgrid border-y py-3">
                    <dt className="text-muted-foreground">License</dt>
                    <dd>MIT, open source</dd>
                  </div>
                </dl>
              </div>
              <figure
                className={cn(
                  "hero__media flex flex-col lg:col-span-6 lg:col-start-7",
                  frameClassName,
                )}
              >
                <div
                  aria-hidden="true"
                  dir="ltr"
                  className="landing-mono flex h-10 shrink-0 items-center gap-2 border-b bg-card px-4 text-[13px] text-muted-foreground"
                >
                  <LockIcon className="size-3 shrink-0" />
                  <span className="truncate">kickflip.{domain}</span>
                </div>
                <div className="relative flex-1">
                  <Capture
                    light={heroStoreLight}
                    dark={heroStoreDark}
                    alt="Kickflip Supply, a demo store on its own subdomain: a yellow cover that reads Decks pressed for street, collection filters and a grid of skateboard products."
                    sizes="(min-width: 1280px) 628px, (min-width: 1024px) 46vw, 100vw"
                    isEager
                    className="absolute inset-0 size-full object-cover object-top"
                  />
                </div>
              </figure>
            </div>
          </div>
        </section>

        <section aria-labelledby="dashboard-heading" id="dashboard">
          <div className="wrap">
            <SectionHead
              id="dashboard-heading"
              title="One dashboard for every store"
            >
              Sales and orders over the last 7 days or up to 12 months, your
              Stripe balance, and sold-out sizes listed beside the latest
              orders. A switcher moves between your stores.
            </SectionHead>
            <figure
              className={cn(frameClassName, "min-h-80 flex-1 lg:min-h-96")}
            >
              <Capture
                light={dashboardLight}
                dark={dashboardDark}
                alt="The Kickflip Supply dashboard: net sales, orders, average order and Stripe balance for the last 30 days, a sales chart, recent orders and the sizes that need restocking."
                sizes="(min-width: 1280px) 1280px, (min-width: 1024px) 100vw, 200vw"
                className="absolute inset-0 size-full object-cover object-top-left"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-(--landing-app) to-transparent"
              />
            </figure>
          </div>
        </section>

        <section aria-labelledby="products-heading" id="products">
          <div className="wrap">
            <div className="grid flex-1 gap-x-6 gap-y-8 max-lg:grid-rows-[auto_1fr] sm:gap-y-10 lg:grid-cols-12">
              <div className="flex flex-col lg:col-span-5">
                <h2 id="products-heading" className={headingClassName}>
                  Products with sizes, prices and stock
                </h2>
                <p className={cn(leadClassName, "mt-5 max-w-[42ch]")}>
                  A product takes up to 10 images and up to 100 variants.
                </p>
                <dl className="mt-6 flex flex-col sm:mt-10 lg:mt-auto">
                  {productRows.map((row) => (
                    <div
                      key={row.term}
                      className="grid gap-x-6 gap-y-0.5 border-t py-3 last:border-b sm:grid-cols-[7rem_1fr] sm:py-4 lg:max-xl:grid-cols-1"
                    >
                      <dt className="font-medium">{row.term}</dt>
                      <dd className="text-soft-foreground">{row.detail}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <figure
                className={cn(
                  frameClassName,
                  "max-lg:min-h-40 lg:col-span-6 lg:col-start-7 lg:self-start lg:p-6",
                )}
              >
                <Capture
                  light={productLight}
                  dark={productDark}
                  alt="The product editor for Classic Deck: four images, and three size variants, each with its own SKU, price and stock."
                  sizes="(min-width: 1280px) 580px, (min-width: 1024px) 44vw, (min-width: 640px) 90vw, 544px"
                  className="h-auto max-lg:absolute max-lg:inset-s-4 max-lg:top-4 max-lg:w-136 max-lg:max-w-none sm:max-lg:inset-s-6 sm:max-lg:top-6 sm:max-lg:w-[calc(100%-3rem)]"
                />
              </figure>
            </div>
          </div>
        </section>

        <LineCarriesColour
          aria-labelledby="style-heading"
          id="style"
          className="landing-band"
        >
          <div className="wrap relative z-1">
            <SectionHead
              id="style-heading"
              title="A style editor with a live preview"
            >
              Pick one of four styles, an accent color and the fonts. The
              preview shows your own store on desktop or phone, in light or
              dark, and buyers see the change once you publish.
            </SectionHead>
            <figure
              data-block=""
              className="relative min-h-52 flex-1 overflow-hidden rounded-xl bg-black shadow-[0_0_0_1px_var(--landing-band-border)] sm:min-h-80"
            >
              <StyleVideo className="absolute inset-0" />
            </figure>
          </div>
        </LineCarriesColour>

        <section
          aria-labelledby="orders-heading"
          id="orders"
          className="max-sm:[--h:2]"
        >
          <div className="wrap">
            <SectionHead
              id="orders-heading"
              title="Payments, shipping and orders"
            >
              Each store sells through its own Stripe account. Stripe&apos;s
              standard pricing applies, and skateshop adds nothing on top.
            </SectionHead>
            <div className="grid flex-1 gap-6 max-sm:grid-rows-[1fr_2fr] sm:max-lg:grid-rows-2 lg:grid-cols-12">
              <article className={cn(cardClassName, "lg:col-span-6")}>
                <div className="flex flex-col gap-2 p-6 xl:p-8">
                  <h3 className="text-xl/7 font-medium tracking-[-0.01em]">
                    Ship orders with a tracking number
                  </h3>
                  <p className="max-w-[52ch] text-soft-foreground">
                    Mark an order shipped and the buyer&apos;s order page shows
                    the tracking number. Refunds and packing slips start from
                    the same page.
                  </p>
                </div>
                <div
                  className={cn(
                    frameClassName,
                    "ms-6 min-h-36 flex-1 rounded-none rounded-ss-lg xl:ms-8",
                  )}
                >
                  <Capture
                    light={orderLight}
                    dark={orderDark}
                    alt="An order in the dashboard marked shipped, with its tracking number, the item, shipping and total, and an activity log from checkout to shipping."
                    sizes="(min-width: 1280px) 596px, (min-width: 1024px) 46vw, 560px"
                    className="absolute inset-s-0 top-0 h-auto w-140 max-w-none sm:w-full"
                  />
                </div>
              </article>
              <div className="grid gap-6 max-sm:grid-rows-[1fr_auto] sm:max-lg:grid-cols-2 lg:col-span-6 lg:grid-rows-2">
                <article className={cardClassName}>
                  <div className="flex flex-col gap-2 p-6 xl:p-8">
                    <h3 className="text-xl/7 font-medium tracking-[-0.01em]">
                      Get paid by Stripe
                    </h3>
                    <p className="text-soft-foreground">
                      Connect Stripe inside the dashboard. Payouts go to your
                      bank, and skateshop never holds the money.
                    </p>
                  </div>
                  <div
                    className={cn(
                      frameClassName,
                      "ms-6 min-h-20 flex-1 rounded-none rounded-ss-lg xl:ms-8",
                    )}
                  >
                    <Capture
                      light={paymentsLight}
                      dark={paymentsDark}
                      alt="The payments page: card payments are on, with the available and pending Stripe balance."
                      sizes="(min-width: 1280px) 596px, (min-width: 1024px) 46vw, 90vw"
                      className="absolute inset-s-0 top-0 h-auto w-full"
                    />
                  </div>
                </article>
                <article className={cardClassName}>
                  <div className="flex flex-col gap-2 p-6 xl:p-8">
                    <h3 className="text-xl/7 font-medium tracking-[-0.01em]">
                      Set delivery rates and local pickup
                    </h3>
                    <p className="text-soft-foreground">
                      Buyers pick a rate at checkout and pay it with their
                      order. Without a rate, shipping is free.
                    </p>
                  </div>
                  <div
                    className={cn(
                      frameClassName,
                      "ms-6 min-h-20 flex-1 rounded-none rounded-ss-lg max-sm:h-32 max-sm:flex-none xl:ms-8",
                    )}
                  >
                    <Capture
                      light={shippingLight}
                      dark={shippingDark}
                      alt="Three shipping rates: standard at $5.99, express at $18.99 and free local pickup."
                      sizes="(min-width: 1280px) 596px, (min-width: 1024px) 46vw, 90vw"
                      className="absolute inset-s-0 top-0 h-auto w-full"
                    />
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="languages-heading" id="languages">
          <div className="wrap">
            <SectionHead
              id="languages-heading"
              title="Storefronts in four languages"
            >
              English, Spanish, German and Arabic. Buyers switch from the
              store&apos;s menu, and Arabic lays the whole page out right to
              left.
            </SectionHead>
            <div className="grid grid-cols-2 gap-3 max-lg:flex-1 max-lg:grid-rows-2 sm:gap-6 lg:grid-cols-4">
              {languages.map((language) => (
                <figure
                  key={language.alt}
                  className={cn(
                    frameClassName,
                    "max-lg:min-h-48 lg:aspect-39/64",
                  )}
                >
                  <Capture
                    light={language.light}
                    dark={language.dark}
                    alt={language.alt}
                    sizes="(min-width: 1280px) 302px, (min-width: 1024px) 22vw, 50vw"
                    className="absolute inset-0 size-full object-cover object-top"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-12 bg-linear-to-t from-(--landing-app) to-transparent lg:hidden"
                  />
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="source-heading" id="source">
          <div className="wrap">
            <div className="grid flex-1 gap-x-6 gap-y-6 sm:gap-y-8 lg:grid-cols-12">
              <div className="flex flex-col items-start lg:col-span-5">
                <h2 id="source-heading" className={headingClassName}>
                  Open source under the MIT license
                </h2>
                <p className={cn(leadClassName, "mt-5 max-w-[42ch]")}>
                  Read the code, or run it yourself. It doubles as a reference
                  for learning commerce.
                </p>
                <pre className="landing-mono mt-5 w-full overflow-hidden rounded-lg bg-card px-4 py-3 text-[13px]/5 shadow-edge sm:mt-10 lg:mt-auto">
                  <code className="flex flex-col wrap-anywhere whitespace-normal">
                    <span>git clone \</span>
                    <span className="ps-[2ch]">
                      {githubUrl.slice(0, githubUrl.lastIndexOf("/") + 1)}
                      <wbr />
                      {githubUrl.slice(githubUrl.lastIndexOf("/") + 1)}
                    </span>
                  </code>
                </pre>
                <a
                  href={githubUrl}
                  className={cn(
                    "group/link mt-2 inline-flex min-h-11 items-center gap-2 rounded-sm font-medium sm:mt-5",
                    focusClassName,
                  )}
                >
                  <span className="landing-link">Read the code on GitHub</span>
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 ease-out group-hover/link:translate-x-0.75 motion-reduce:transition-none"
                  />
                </a>
              </div>
              <dl className="flex flex-col lg:col-span-6 lg:col-start-7">
                {stack.map((item) => (
                  <div
                    key={item.name}
                    className="flex flex-1 flex-col justify-center gap-0.5 border-t py-3 last:border-b sm:gap-1 sm:py-4 lg:py-5"
                  >
                    <dt className="text-xl/7 font-medium tracking-[-0.01em]">
                      {item.name}
                    </dt>
                    <dd className="text-soft-foreground">{item.detail}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
      </Main>
      <LandingFooter className={fontClassName} />
    </>
  );
}
