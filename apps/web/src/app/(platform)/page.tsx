import type { Metadata, Viewport } from "next";

import { Show } from "@clerk/nextjs";
import { buttonVariants } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";
import { Host_Grotesk, JetBrains_Mono } from "next/font/google";
import Image from "next/image";
import Link from "next/link";

import { StoreHeading } from "@/components/landing/store-heading";
import { StoreLink } from "@/components/landing/store-link";
import { LogoMark } from "@/components/logo-mark";
import { demoStoreSlug } from "@/lib/site";

import styles from "./landing.module.css";

const host = Host_Grotesk({ subsets: ["latin"] });
const mono = JetBrains_Mono({ subsets: ["latin"] });
const landing = cn(host.className, styles.landing);
const githubUrl = "https://github.com/sadmann7/skateshop";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f8f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export const metadata: Metadata = {
  title: "An online store of your own",
  description:
    "Build a storefront in four languages, track stock and orders, and take payments through your own Stripe account.",
  other: { "page-type": "software", "site-kind": "software" },
};

function StoreAction() {
  const className = cn(
    buttonVariants({ size: "lg" }),
    "hover:bg-primary/90",
    styles.action,
  );
  return (
    <>
      <Show when="signed-out">
        <Link href="/sign-up" className={className}>
          Open a store <ArrowRightIcon aria-hidden="true" />
        </Link>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className={className}>
          Dashboard <ArrowRightIcon aria-hidden="true" />
        </Link>
      </Show>
    </>
  );
}

function LandingHeader() {
  return (
    <header className={cn(landing, styles.header, "nav")}>
      <div className="wrap">
        <Link
          href="/"
          className="flex items-center gap-2 text-xl font-semibold tracking-tight"
        >
          <LogoMark className="size-7" />
          <span className="max-[359px]:sr-only">skateshop</span>
        </Link>
        <nav aria-label="Main" className="hidden gap-7 md:flex">
          <a href="#storefront">Storefront</a>
          <a href="#dashboard">Sales</a>
          <a href={githubUrl}>
            GitHub <ArrowUpRightIcon aria-hidden="true" />
          </a>
        </nav>
        <div className="flex items-center gap-4 sm:gap-6">
          <Show when="signed-out">
            <Link href="/sign-in">Sign in</Link>
          </Show>
          <StoreAction />
        </div>
      </div>
    </header>
  );
}

function LandingFooter() {
  return (
    <footer className={cn(landing, "closing", styles.closing)}>
      <div className="wrap">
        <div className="flex flex-1 flex-col justify-between gap-8">
          <div className="flex flex-col justify-between gap-8 sm:flex-row sm:items-center">
            <StoreHeading />
            <StoreAction />
          </div>
          <div aria-hidden="true" className={styles.wordmark}>
            skateshop
          </div>
        </div>
        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-6 border-t pt-6 sm:grid-cols-12"
        >
          <div className="col-span-2 sm:col-span-6">
            <a href={githubUrl}>
              Open source on GitHub <ArrowUpRightIcon aria-hidden="true" />
            </a>
            <p className="text-sm text-muted-foreground">
              Released under the MIT license.
            </p>
          </div>
          <div className="sm:col-span-3">
            <p className={mono.className}>Demo stores</p>
            <StoreLink slug={demoStoreSlug}>Kickflip Supply</StoreLink>
            <StoreLink slug="rayo">Rayo Skate</StoreLink>
          </div>
          <div className="sm:col-span-3">
            <p className={mono.className}>Account</p>
            <Show when="signed-out">
              <Link href="/sign-in">Sign in</Link>
              <Link href="/sign-up">Sign up</Link>
            </Show>
            <Show when="signed-in">
              <Link href="/dashboard">Dashboard</Link>
            </Show>
          </div>
        </nav>
      </div>
    </footer>
  );
}

export default function Page() {
  return (
    <>
      <LandingHeader />
      <main
        id="main-content"
        className={landing}
        data-type="software"
        data-buttons="pill"
        data-motion=""
      >
        <section
          className={cn("hero hero--centred", styles.hero)}
          data-enter=""
          aria-labelledby="hero-heading"
        >
          <div className="wrap">
            <div className="hero-text flex h-full flex-col">
              <div>
                <h1 id="hero-heading">
                  An online store <span>of your own</span>
                </h1>
                <p>
                  Choose a store address, sell in 4 languages and get paid
                  through your own Stripe account.
                </p>
                <div className="flex flex-col justify-center gap-3 sm:flex-row">
                  <StoreAction />
                  <StoreLink
                    slug={demoStoreSlug}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "lg" }),
                      styles.action,
                    )}
                  >
                    See a demo store <ArrowUpRightIcon aria-hidden="true" />
                  </StoreLink>
                </div>
              </div>
              <div className={cn("hero__window", styles.window)} data-visual="">
                <picture>
                  <source
                    media="(max-width: 639px)"
                    srcSet="/images/landing/deck-mobile.webp"
                    width="390"
                    height="565"
                  />
                  <Image
                    src="/images/landing/deck.webp"
                    width={1120}
                    height={652}
                    unoptimized
                    loading="eager"
                    fetchPriority="high"
                    alt="Kickflip Supply’s Classic Deck with photos, shipping rates and available sizes."
                  />
                </picture>
              </div>
            </div>
          </div>
        </section>
        <section
          id="storefront"
          className={cn("section", styles.storefront)}
          aria-labelledby="style-heading"
        >
          <div className="wrap">
            <div className={styles.intro}>
              <h2 id="style-heading">Style your storefront</h2>
              <p>
                Preview fonts and colors on desktop and mobile before
                publishing. Write your listings in English, Spanish, German or
                Arabic. The Arabic storefront uses a right-to-left layout.
              </p>
            </div>
            <picture className="app-frame" data-visual="">
              <source
                media="(max-width: 639px)"
                srcSet="/images/landing/editor-mobile.webp"
                width="390"
                height="670"
              />
              <Image
                src="/images/landing/editor.webp"
                width={1300}
                height={712}
                unoptimized
                alt="Skateshop’s style editor with storefront presets for Kickflip Supply."
              />
            </picture>
          </div>
        </section>
        <section
          id="dashboard"
          className={cn("section", styles.dashboard)}
          aria-labelledby="orders-heading"
        >
          <div className="wrap">
            <div>
              <h2 id="orders-heading">Sales and orders</h2>
              <p>
                Switch stores in your dashboard to see what sold and what to
                ship.
              </p>
              <dl>
                <dt>Products and variants</dt>
                <dd>
                  Set prices and track stock for each size or color. Checkout
                  holds stock while buyers pay.
                </dd>
                <dt>Stripe payments</dt>
                <dd>
                  Buyers check out as guests and pay your store’s Stripe account
                  directly.
                </dd>
                <dt>Shipping</dt>
                <dd>
                  Set rates and add a tracking number when you ship an order.
                </dd>
              </dl>
            </div>
            <Image
              src="/images/landing/sales.webp"
              width={760}
              height={827}
              unoptimized
              data-visual=""
              alt="Kickflip Supply demo dashboard showing net sales, orders and average order value over 30 days."
            />
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}
