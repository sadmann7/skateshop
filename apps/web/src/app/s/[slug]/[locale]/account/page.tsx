import type { Metadata } from "next";

import {
  type BuyerOrderSummary,
  listBuyerAddresses,
  listBuyerOrders,
  maxBuyerAddresses,
  maxBuyerOrders,
} from "@skateshop/db/buyers";
import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { BuyAgainButton } from "@/components/buy-again-button";
import { StoreHeader } from "@/components/store-header";
import { accountPath, formatAddressLines } from "@/lib/buyer-account";
import { getSignedInBuyer } from "@/lib/buyer-session";
import { getDb } from "@/lib/db";
import { formatPrice, isolate } from "@/lib/format";
import { needsPostalCode } from "@/lib/gift-card-tax";
import { getTranslator, type Translator } from "@/lib/i18n";
import { formatOrderNumber, getOrderStatusPath } from "@/lib/orders";
import { hasStoreAccent } from "@/lib/store-branding";
import { getStorefront, mapLocalePaths } from "@/lib/storefront";

import { signOut } from "./actions";
import { AddressBook } from "./address-book";
import { SignInForm } from "./sign-in-form";
import { accountTextButton } from "./styles";

type AccountPageProps = PageProps<"/s/[slug]/[locale]/account">;

export async function generateMetadata({
  params,
}: AccountPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return { title: t("account.title"), robots: { index: false } };
}

const accountMainClassName =
  "mx-auto flex w-full max-w-140 flex-1 flex-col gap-8 bg-(--s-background) px-4 pt-10 pb-12 lg:max-w-164 lg:gap-10 lg:px-12 lg:pt-20 lg:pb-30";

export default async function AccountPage({
  params,
  searchParams,
}: AccountPageProps) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) {
    permanentRedirect(storefront.href(accountPath));
  }

  const alternates = mapLocalePaths(
    Object.fromEntries(storefront.locales.map((code) => [code, accountPath])),
    storefront.href,
  );

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent
          storefront={storefront}
          locale={locale}
          searchParams={searchParams}
        />
      </Suspense>
    </>
  );
}

function AccountSkeleton() {
  return (
    <Main
      id={MAIN_CONTENT_ID}
      aria-busy="true"
      className={accountMainClassName}
    >
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-56 rounded-(--s-radius-badge)" />
        <Skeleton className="h-5 w-72 rounded-(--s-radius-badge)" />
      </div>
      <Skeleton aria-hidden="true" className="h-40 rounded-(--s-radius-tile)" />
    </Main>
  );
}

async function AccountContent({
  storefront,
  locale,
  searchParams,
}: {
  storefront: Storefront;
  locale: string;
  searchParams: AccountPageProps["searchParams"];
}) {
  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const hasAccent = hasStoreAccent(store.accentColor);
  const buyer = await getSignedInBuyer(store.id);

  if (!buyer) {
    const { next } = await searchParams;
    return (
      <Main id={MAIN_CONTENT_ID} className={accountMainClassName}>
        <div className="flex flex-col gap-2 lg:gap-3">
          <h1 className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) lg:text-[32px]/10">
            {t("account.signInHeading", { store: store.name })}
          </h1>
          <p className="text-[15px]/6 text-pretty text-(--s-body)">
            {t("account.signInIntro")}
          </p>
        </div>
        <div className="rounded-(--s-radius-tile) bg-(--s-subtle) p-4 shadow-(--s-panel-ring) lg:p-6">
          <SignInForm
            slug={store.slug}
            locale={locale}
            next={typeof next === "string" ? next : ""}
            hasAccent={hasAccent}
            labels={{
              email: t("account.email"),
              sendCode: t("account.sendCode"),
              sending: t("account.sending"),
              guestNote: t("account.guestNote"),
              codeHeading: t("account.codeHeading"),
              codeIntro: t("account.codeIntro", { email: "{email}" }),
              code: t("account.code"),
              verify: t("account.verify"),
              verifying: t("account.verifying"),
              resend: t("account.resend"),
              otherEmail: t("account.otherEmail"),
              resent: t("account.resent"),
            }}
            errors={{
              emailInvalid: t("account.errors.emailInvalid"),
              busy: t("account.errors.busy"),
              failed: t("account.errors.failed"),
              unavailable: t("account.errors.unavailable"),
              codeInvalid: t("account.errors.codeInvalid"),
              codeExpired: t("account.errors.codeExpired"),
            }}
          />
        </div>
      </Main>
    );
  }

  const db = await getDb();
  const [orders, addresses] = await Promise.all([
    listBuyerOrders(db, store.id, buyer.email),
    listBuyerAddresses(db, store.id, buyer.id),
  ]);
  const countryName =
    new Intl.DisplayNames([storefront.locale], { type: "region" }).of(
      store.country.toUpperCase(),
    ) ?? store.country.toUpperCase();

  return (
    <Main id={MAIN_CONTENT_ID} className={accountMainClassName}>
      <div className="flex flex-col gap-2">
        <h1 className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) lg:text-[32px]/10">
          {t("account.heading")}
        </h1>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="text-[15px]/6 text-(--s-body)">
            {t("account.signedInAs", { email: isolate(buyer.email) })}
          </p>
          <form action={signOut.bind(null, store.slug, locale)}>
            <button type="submit" className={accountTextButton}>
              {t("account.signOut")}
            </button>
          </form>
        </div>
      </div>

      <section aria-labelledby="account-orders" className="flex flex-col gap-3">
        <h2
          id="account-orders"
          className="text-base/6 font-semibold text-(--s-foreground)"
        >
          {t("account.ordersHeading")}
        </h2>
        {orders.length === 0 ? (
          <p className="text-sm/5 text-pretty text-(--s-body)">
            {t("account.noOrders", { email: isolate(buyer.email) })}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                storefront={storefront}
                locale={locale}
                t={t}
              />
            ))}
          </ul>
        )}
        {orders.length >= maxBuyerOrders ? (
          <p className="text-[13px]/5 text-(--s-soft)">
            {t("account.ordersLimit", { count: maxBuyerOrders })}
          </p>
        ) : null}
      </section>

      <section
        aria-labelledby="account-addresses"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h2
            id="account-addresses"
            className="text-base/6 font-semibold text-(--s-foreground)"
          >
            {t("account.addressesHeading")}
          </h2>
          <p className="text-[13px]/5 text-pretty text-(--s-soft) lg:text-sm/5">
            {t("account.addressesIntro", { country: countryName })}
          </p>
        </div>
        <AddressBook
          slug={store.slug}
          locale={locale}
          hasAccent={hasAccent}
          isFull={addresses.length >= maxBuyerAddresses}
          needsPostalCode={needsPostalCode(store.country)}
          addresses={addresses.map((address) => ({
            id: address.id,
            isDefault: address.isDefault,
            lines: formatAddressLines(address),
            name: address.name,
            line1: address.line1,
            line2: address.line2 ?? "",
            city: address.city,
            state: address.state ?? "",
            postalCode: address.postalCode,
          }))}
          labels={getAddressLabels(t)}
          errors={{
            addressRequired: t("account.addressErrors.addressRequired"),
            full: t("account.addressErrors.full", { count: maxBuyerAddresses }),
            missing: t("account.addressErrors.missing"),
            busy: t("account.addressErrors.busy"),
            unavailable: t("account.addressErrors.unavailable"),
          }}
        />
      </section>
    </Main>
  );
}

function getAddressLabels(t: Translator) {
  return {
    empty: t("account.noAddresses"),
    add: t("account.addAddress"),
    newAddress: t("account.newAddress"),
    edit: t("account.editAddress"),
    editLabel: t("account.editAddressLabel", { name: "{name}" }),
    delete: t("account.deleteAddress"),
    deleteLabel: t("account.deleteAddressLabel", { name: "{name}" }),
    makeDefault: t("account.makeDefault"),
    makeDefaultLabel: t("account.makeDefaultLabel", { name: "{name}" }),
    defaultBadge: t("account.defaultBadge"),
    save: t("account.saveAddress"),
    saving: t("account.saving"),
    cancel: t("account.cancel"),
    isDefault: t("account.isDefault"),
    saved: t("account.addressSaved"),
    deleted: t("account.addressDeleted"),
    defaultChanged: t("account.defaultChanged"),
    full: t("account.addressErrors.full", { count: maxBuyerAddresses }),
    name: t("cart.addressName"),
    line1: t("cart.addressLine1"),
    line2: t("cart.addressLine2"),
    city: t("cart.addressCity"),
    state: t("cart.addressState"),
    postalCode: t("cart.addressPostalCode"),
  };
}

function getOrderStatusKey(order: BuyerOrderSummary) {
  if (order.status === "fulfilled") return "shipped";
  if (order.status === "canceled") return "canceled";
  if (order.status === "refunded") return "refunded";
  return "paid";
}

function OrderCard({
  order,
  storefront,
  locale,
  t,
}: {
  order: BuyerOrderSummary;
  storefront: Storefront;
  locale: string;
  t: Translator;
}) {
  const displayLocale: Locale = storefront.locale;
  const number = formatOrderNumber(order.id);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const images = order.items.flatMap((item) =>
    item.imageUrl ? [item.imageUrl] : [],
  );
  const orderLabel = t("account.orderNumber", { number: isolate(number) });

  return (
    <li className="flex flex-col gap-3 rounded-(--s-radius-tile) bg-(--s-subtle) px-4 py-3.5 shadow-(--s-panel-ring) lg:px-5 lg:py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-sm/5 font-semibold text-(--s-foreground)">
            {orderLabel}
          </h3>
          <p className="text-[13px]/5 text-(--s-soft)">
            {t("account.placedOn", {
              date: new Intl.DateTimeFormat(displayLocale, {
                dateStyle: "medium",
                timeZone: "UTC",
              }).format(order.createdAt),
            })}
            {" · "}
            {t("account.items", { count: itemCount })}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-sm/5 font-medium text-(--s-foreground) tabular-nums">
            <bdi dir="ltr">
              {formatPrice(order.total, order.currency, displayLocale)}
            </bdi>
          </span>
          <span className="rounded-(--s-radius-badge) bg-(--s-tile) px-2 py-0.5 text-xs/4 font-medium text-(--s-foreground)">
            {t(`account.status.${getOrderStatusKey(order)}`)}
          </span>
        </div>
      </div>
      <p className="flex items-center gap-2 text-[13px]/5 text-(--s-body)">
        {images.slice(0, 4).map((url, index) => (
          <Image
            key={`${url}-${index}`}
            src={url}
            alt=""
            width={36}
            height={36}
            sizes="36px"
            className="size-9 shrink-0 rounded-(--s-radius-badge) bg-(--s-tile) object-cover"
          />
        ))}
        <bdi className="min-w-0 truncate">
          {new Intl.ListFormat(displayLocale, { type: "unit" }).format(
            order.items.map((item) => item.productName),
          )}
        </bdi>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <BuyAgainButton
          slug={storefront.store.slug}
          locale={locale}
          statusToken={order.statusToken}
          label={t("account.buyAgain")}
          pendingLabel={t("account.buyingAgain")}
          accessibleLabel={`${t("account.buyAgain")}, ${orderLabel}`}
          errors={{
            soldOut: t("account.buyAgainSoldOut"),
            full: t("cart.full"),
            unavailable: t("account.buyAgainUnavailable"),
          }}
        />
        <Link
          href={storefront.href(getOrderStatusPath(order.statusToken))}
          aria-label={`${t("account.viewOrder")}, ${orderLabel}`}
          className={accountTextButton}
        >
          {t("account.viewOrder")}
        </Link>
      </div>
    </li>
  );
}
