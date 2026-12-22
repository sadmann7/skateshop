import "../s/[slug]/[locale]/storefront.css";
import "./landing.css";
import type { Metadata, Viewport } from "next";

import { Main } from "@skateshop/ui/components/main";

import { FeatureReceipt } from "@/components/landing/feature-receipt";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingHero } from "@/components/landing/landing-hero";
import {
  githubUrl,
  landingHeadline,
  linkClassName,
} from "@/components/landing/landing-links";
import { LandingStore } from "@/components/landing/landing-store";
import {
  LanguageStore,
  type StoreLabels,
} from "@/components/landing/language-store";
import { OrderDesk } from "@/components/landing/order-desk";
import { SaleSplit } from "@/components/landing/sale-split";
import { fontArabic } from "@/lib/fonts";
import { messages } from "@/lib/i18n";
import { fontLandingDisplay } from "@/lib/landing-font";
import { type Locale, locales } from "@/lib/locales";
import { paymentCopy } from "@/lib/payment-copy";
import { getRootDomain } from "@/lib/tenancy";

export const metadata: Metadata = {
  title: { absolute: `Skateshop: ${landingHeadline}` },
  description: paymentCopy.description,
  alternates: { canonical: "/" },
};

export const viewport: Viewport = { themeColor: "#ffc800" };

function getDisplayDomain() {
  const rootDomain = getRootDomain();
  return rootDomain === "localhost" ? "skateshop.dev" : rootDomain;
}

const storeLabels = Object.fromEntries(
  locales.map((locale) => {
    const { store, cart } = messages[locale];
    return [
      locale,
      {
        allProducts: store.allProducts,
        inStock: store.inStock,
        shipping: store.shipping,
        shipsTo: store.shipsTo,
        add: cart.add,
        secure: cart.secure,
      },
    ];
  }),
) as Record<Locale, StoreLabels>;

export default function Page() {
  const domain = getDisplayDomain();

  return (
    <div className={`landing ${fontLandingDisplay.variable}`}>
      <LandingStore>
        <Main id="main-content">
          <LandingHero
            domain={domain}
            lead={paymentCopy.heroLead}
            note={paymentCopy.heroNote}
            header={<LandingHeader />}
          />

          <SaleSplit lead={paymentCopy.moneyLead} />

          <section aria-labelledby="orders-heading" id="orders">
            <div className="wrap">
              <h2 id="orders-heading" className="landing-heading max-w-[20ch]">
                Orders reach your dashboard already paid
              </h2>
              <p className="landing-lead mt-5 mb-10 sm:mb-14">
                {paymentCopy.ordersLead}
              </p>
              <OrderDesk />
            </div>
          </section>

          <section aria-labelledby="languages-heading" id="languages">
            <div className="wrap">
              <h2
                id="languages-heading"
                className="landing-heading max-w-[20ch]"
              >
                Your store in the buyer’s language
              </h2>
              <p className="landing-lead mt-5">
                The store’s buttons, cart and emails are already translated. You
                write your products’ names and descriptions in each language you
                sell in.
              </p>
              <LanguageStore
                labels={storeLabels}
                arabicClassName={fontArabic.variable}
              />
            </div>
          </section>

          <section aria-labelledby="included-heading" id="included">
            <div className="wrap">
              <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-6">
                <div className="lg:col-span-5">
                  <h2 id="included-heading" className="landing-heading">
                    Every feature, and no paid plan
                  </h2>
                  <p className="landing-lead mt-5">
                    Why is it free? skateshop is an open source project. There
                    is nothing to upgrade to, and{" "}
                    <a href={githubUrl} className={linkClassName}>
                      anyone can read the code
                    </a>
                    . You can take your products and orders out as CSV files any
                    time.
                  </p>
                </div>
                <div className="lg:col-span-6 lg:col-start-7">
                  <FeatureReceipt domain={domain} />
                </div>
              </div>
            </div>
          </section>
        </Main>
        <LandingFooter
          verb={paymentCopy.closingVerb}
          lead={paymentCopy.closingLead}
        />
      </LandingStore>
    </div>
  );
}
