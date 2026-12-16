import "../s/[slug]/[locale]/storefront.css";
import "./landing.css";
import type { Viewport } from "next";

import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";

import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { focusClassName } from "@/components/landing/landing-links";
import { OpenStoreButton } from "@/components/landing/open-store-button";
import { OrderDemo } from "@/components/landing/order-demo";
import { PaymentsPanel } from "@/components/landing/payments-panel";
import { StoreLink } from "@/components/landing/store-link";
import { StoreWindow } from "@/components/landing/store-window";
import { maxLineQuantity } from "@/lib/cart-limits";
import { getTranslator } from "@/lib/i18n";
import { fontLanding, fontLandingMono } from "@/lib/landing-fonts";
import { demoStoreSlug } from "@/lib/site";
import { getStoreThemeStyle } from "@/lib/store-branding";
import { getStoreStyleAttributes, resolveStoreStyle } from "@/lib/store-styles";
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

function getDisplayDomain() {
  const rootDomain = getRootDomain();
  return rootDomain === "localhost" ? "skateshop.dev" : rootDomain;
}

function getStoreWindowProps() {
  const t = getTranslator("en");
  return {
    storeName: "Kickflip Supply",
    headline: "Decks pressed for street.",
    tagline:
      "Decks, wheels and hardware for street skating. Ships from Columbus, Ohio.",
    themeStyle: getStoreThemeStyle("#FFC800"),
    surface: getStoreStyleAttributes(
      resolveStoreStyle({
        style: "plain",
        colorMode: "system",
        accentStrength: null,
        headingFont: null,
        bodyFont: null,
      }),
      true,
    ),
    labels: {
      title: t("cart.title"),
      cart: t("cart.title"),
      close: t("cart.closeSheet"),
      empty: t("cart.empty"),
      add: t("cart.add"),
      added: t("cart.addedShort"),
      lowStock: t("store.lowStock", { count: "{count}" }),
      quantity: t("cart.quantity"),
      orderLimit: t("cart.orderLimit", { count: maxLineQuantity }),
      decrease: t("cart.decrease"),
      increase: t("cart.increase"),
      remove: t("cart.remove"),
      subtotal: t("cart.subtotal"),
      checkout: t("cart.checkout"),
      secure: t("cart.secure"),
    },
  };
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
            <div className="hero-text grid flex-1 grid-rows-[auto_minmax(15rem,1fr)] gap-x-6 gap-y-6 sm:gap-y-8 lg:grid-cols-12 lg:grid-rows-1">
              <div className="hero__text flex flex-col lg:col-span-5">
                <h1
                  id="hero-heading"
                  className="text-[2.5rem]/[1.02] tracking-[-0.04em] text-balance sm:text-[3.25rem]/[1.02] xl:text-7xl/[1.02]"
                >
                  The open source store builder for small shops
                </h1>
                <p className="hero__lead mt-4 max-w-[42ch] text-[1.0625rem]/[1.5] text-pretty text-soft-foreground sm:mt-6 sm:text-xl/normal">
                  Open a store on its own address, list what you sell and take
                  payment through your own Stripe account. The skate gear is
                  only the demo.
                </p>
                <div className="btn-row mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row">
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
              <StoreWindow
                domain={domain}
                {...getStoreWindowProps()}
                className="hero__media app-frame rounded-xl shadow-edge lg:col-span-6 lg:col-start-7"
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="orders-heading" id="orders">
          <div className="wrap">
            <SectionHead
              id="orders-heading"
              title="Orders arrive paid and ready to ship"
            >
              Stripe confirms the payment before an order reaches you. Mark it
              shipped with a tracking number, and the buyer gets an email with
              it.
            </SectionHead>
            <div
              data-block=""
              data-ui=""
              data-visual=""
              className={cn("app-frame frame", frameClassName)}
            >
              <OrderDemo />
            </div>
          </div>
        </section>

        <section aria-labelledby="payments-heading" id="payments">
          <div className="wrap">
            <SectionHead
              id="payments-heading"
              title="Payouts to your own Stripe account"
            >
              Connect Stripe inside the dashboard, and payouts go to your bank.
              Stripe&apos;s standard pricing applies, and skateshop adds nothing
              on top.
            </SectionHead>
            <div
              data-block=""
              data-ui=""
              data-visual=""
              className={cn("app-frame frame", frameClassName)}
            >
              <PaymentsPanel />
            </div>
          </div>
        </section>
      </Main>
      <LandingFooter className={fontClassName} />
    </>
  );
}
