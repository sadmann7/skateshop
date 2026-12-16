import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import type { Storefront } from "@/lib/storefront";

import { StoreHeader } from "@/components/store-header";
import { formatPrice, isolate } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { hasStoreAccent } from "@/lib/store-branding";
import {
  getLiveCanAcceptPayments,
  getStorefront,
  giftCardsPath,
  mapLocalePaths,
} from "@/lib/storefront";

import { GiftCardForm } from "./gift-card-form";

type GiftCardsPageProps = PageProps<"/s/[slug]/[locale]/gift-cards">;

export async function generateMetadata({
  params,
}: GiftCardsPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront?.store.hasGiftCards) return {};

  const t = getTranslator(storefront.locale);
  return {
    title: t("giftCards.title"),
    description: t("giftCards.intro"),
    openGraph: {
      siteName: storefront.store.name,
      title: t("giftCards.heading", { store: storefront.store.name }),
    },
  };
}

export default async function GiftCardsPage({
  params,
  searchParams,
}: GiftCardsPageProps) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront?.store.hasGiftCards) notFound();
  if (storefront.store.giftCardAmounts.length === 0) notFound();
  if (storefront.isDefaultLocalePrefixed) {
    permanentRedirect(storefront.href(giftCardsPath));
  }

  const t = getTranslator(storefront.locale);
  const alternates = mapLocalePaths(
    Object.fromEntries(storefront.locales.map((code) => [code, giftCardsPath])),
    storefront.href,
  );

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <Main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <div className="mx-auto flex w-full max-w-140 flex-1 flex-col gap-6 px-4 pt-8 pb-12 md:gap-8 md:pt-14 md:pb-24">
          <div className="flex flex-col gap-2 md:gap-3">
            <h1 className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) lg:text-[32px]/10">
              {t("giftCards.heading", { store: storefront.store.name })}
            </h1>
            <p className="text-[15px]/6 text-pretty text-(--s-body)">
              {t("giftCards.intro")}
            </p>
          </div>
          <Suspense fallback={<GiftCardFormSkeleton />}>
            <GiftCardPurchase
              storefront={storefront}
              locale={locale}
              searchParams={searchParams}
            />
          </Suspense>
        </div>
      </Main>
    </>
  );
}

function GiftCardFormSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-14 rounded-(--s-radius-button)" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-(--s-radius-tile)" />
    </div>
  );
}

async function GiftCardPurchase({
  storefront,
  locale,
  searchParams,
}: {
  storefront: Storefront;
  locale: string;
  searchParams: GiftCardsPageProps["searchParams"];
}) {
  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const [canAcceptPayments, query] = await Promise.all([
    getLiveCanAcceptPayments(store.id),
    searchParams,
  ]);
  if (!canAcceptPayments) {
    return (
      <p className="text-sm/5 text-(--s-body)">{t("giftCards.unavailable")}</p>
    );
  }

  const errorKeys = [
    "amount",
    "recipientEmail",
    "nameTooLong",
    "messageTooLong",
    "unavailable",
    "demo",
    "busy",
    "failed",
  ] as const;

  return (
    <GiftCardForm
      slug={store.slug}
      locale={locale}
      hasAccent={hasStoreAccent(store.accentColor)}
      amounts={store.giftCardAmounts.map((amount) => ({
        value: amount,
        label: formatPrice(amount, store.currency, storefront.locale),
        buyLabel: t("giftCards.buy", {
          amount: isolate(
            formatPrice(amount, store.currency, storefront.locale),
          ),
        }),
      }))}
      isCanceled={query.checkout === "canceled"}
      labels={{
        amount: t("giftCards.amount"),
        recipientEmail: t("giftCards.recipientEmail"),
        recipientName: t("giftCards.recipientName"),
        senderName: t("giftCards.senderName"),
        message: t("giftCards.message"),
        optional: t("giftCards.optional"),
        messageHint: t("giftCards.messageHint"),
        secure: t("giftCards.secure"),
        canceled: t("giftCards.canceled"),
      }}
      errors={Object.fromEntries(
        errorKeys.map((key) => [key, t(`giftCards.errors.${key}`)]),
      )}
    />
  );
}
