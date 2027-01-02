import type { Metadata } from "next";

import { getStoreOrder, type StoreOrderDetail } from "@skateshop/db/orders";
import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import { cookies } from "next/headers";
import Image from "next/image";
import { notFound } from "next/navigation";

import { VariantName } from "@/components/variant-name";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getDirection, isLocale, type Locale } from "@/lib/locales";
import { formatCityLine, formatOrderNumber, isOrderId } from "@/lib/orders";
import { requireStoreAccess, type StoreAccess } from "@/lib/store-access";
import { getTaxBehavior } from "@/lib/tax";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { PackingSlipDate } from "./packing-slip-date";
import { PackingSlipToolbar } from "./packing-slip-toolbar";
import { hidePricesCookie, maxPackingSlips } from "./packing-slips";

export const metadata: Metadata = {
  title: "Packing slips",
  robots: { index: false },
};

type Order = NonNullable<StoreOrderDetail>;
type Store = StoreAccess;

function getOrderIds(value: string | string[] | undefined) {
  const ids = (Array.isArray(value) ? value.join(",") : (value ?? ""))
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(isOrderId);
  return [...new Set(ids)].slice(0, maxPackingSlips);
}

export default async function PackingSlipsPage({
  params,
  searchParams,
}: PageProps<"/packing-slips/[slug]">) {
  const [{ slug }, search, cookieStore] = await Promise.all([
    params,
    searchParams,
    cookies(),
  ]);
  const store = await requireStoreAccess(slug, "orders");
  const db = await getDb();
  const orders = (
    await Promise.all(
      getOrderIds(search.orders).map((id) => getStoreOrder(db, store.id, id)),
    )
  ).filter((order): order is Order => order !== undefined);
  if (orders.length === 0) notFound();

  const showPrices = cookieStore.get(hidePricesCookie)?.value !== "1";
  const rootDomain = getRootDomain();
  const storeHost = getStoreUrl(store, rootDomain, rootDomain).replace(
    /^https?:\/\//,
    "",
  );

  return (
    <div className="min-h-dvh bg-muted/40 print:min-h-0 print:bg-white">
      <style>
        {
          "@page { margin: 14mm; } @media print { html { color-scheme: light !important; } html, body { background: white; } }"
        }
      </style>
      <PackingSlipToolbar
        slug={store.slug}
        count={orders.length}
        showPrices={showPrices}
        backHref={
          orders.length === 1
            ? `/dashboard/${store.slug}/orders/${orders[0]?.id}`
            : `/dashboard/${store.slug}/orders`
        }
      />
      <Main
        id="main-content"
        className="mx-auto flex max-w-208 flex-col gap-6 px-4 pt-6 pb-16 print:max-w-none print:gap-0 print:p-0"
      >
        {orders.map((order) => (
          <PackingSlip
            key={order.id}
            order={order}
            store={store}
            storeHost={storeHost}
            showPrices={showPrices}
          />
        ))}
      </Main>
    </div>
  );
}

const countryNames = new Map<string, Intl.DisplayNames>();

function getCountryName(country: string, locale: Locale) {
  let names = countryNames.get(locale);
  if (!names) {
    names = new Intl.DisplayNames([locale], { type: "region" });
    countryNames.set(locale, names);
  }
  return names.of(country.toUpperCase()) ?? country;
}

function PackingSlip({
  order,
  store,
  storeHost,
  showPrices,
}: {
  order: Order;
  store: Store;
  storeHost: string;
  showPrices: boolean;
}) {
  const locale: Locale = isLocale(order.locale)
    ? order.locale
    : isLocale(store.defaultLocale)
      ? store.defaultLocale
      : "en";
  const t = getTranslator(locale);
  const items = order.items
    .map((item) => ({
      ...item,
      quantity: item.quantity - item.refundedQuantity,
    }))
    .filter((item) => item.quantity > 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const price = (amount: number) => formatPrice(amount, order.currency, locale);
  const address = order.shippingAddress;
  const totals = [
    { label: t("orderEmails.subtotal"), value: price(order.subtotal) },
    order.shippingTotal > 0
      ? { label: t("orderEmails.shipping"), value: price(order.shippingTotal) }
      : null,
    order.discountTotal > 0
      ? {
          label: t("orderEmails.discount"),
          value: `−${price(order.discountTotal)}`,
        }
      : null,
    order.giftCardTotal > 0
      ? {
          label: t("orderEmails.giftCardPayment"),
          value: `−${price(order.giftCardTotal)}`,
        }
      : null,
    order.taxTotal > 0
      ? {
          label:
            getTaxBehavior(order.currency) === "inclusive"
              ? t("orderEmails.taxIncluded")
              : t("orderEmails.tax"),
          value: price(order.taxTotal),
        }
      : null,
    order.refundedAmount > 0
      ? {
          label: t("orderEmails.refunded"),
          value: `−${price(order.refundedAmount)}`,
        }
      : null,
    {
      label: t("orderEmails.total"),
      value: price(order.total - order.refundedAmount),
      isTotal: true,
    },
  ].filter((row) => row !== null);
  const number = formatOrderNumber(order.id);

  return (
    <article
      lang={locale}
      dir={getDirection(locale)}
      aria-label={`${t("packingSlip.title")} ${number}`}
      className="flex flex-col gap-8 rounded-xl bg-white p-5 text-[0.8125rem] leading-5 text-neutral-900 shadow-edge-popover sm:p-12 print:break-after-page print:rounded-none print:p-0 print:shadow-none print:last:break-after-auto"
    >
      <header className="flex items-start justify-between gap-6">
        <div className="flex min-w-0 items-center gap-3">
          {store.logo ? (
            <Image
              src={store.logo}
              alt=""
              width={40}
              height={40}
              className="size-10 shrink-0 rounded-lg object-contain"
            />
          ) : null}
          <div className="flex min-w-0 flex-col">
            <bdi className="truncate text-base leading-6 font-semibold">
              {store.name}
            </bdi>
            <span className="text-xs text-neutral-500">
              <bdi dir="ltr">{storeHost}</bdi>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end text-end">
          <span className="text-xs tracking-wide text-neutral-500 uppercase">
            {t("packingSlip.title")}
          </span>
          <span className="font-mono text-base leading-6 font-medium">
            <bdi dir="ltr">{number}</bdi>
          </span>
        </div>
      </header>

      <dl className="grid grid-cols-1 gap-6 border-y border-neutral-200 py-6 sm:grid-cols-3 print:grid-cols-3">
        <div className="flex flex-col gap-1 sm:col-span-2 print:col-span-2">
          <dt className="text-xs text-neutral-500">
            {t("packingSlip.shipTo")}
          </dt>
          <dd>
            {address ? (
              <address className="not-italic">
                <bdi className="font-medium">{address.name}</bdi>
                <br />
                <bdi>{address.line1}</bdi>
                {address.line2 ? (
                  <>
                    <br />
                    <bdi>{address.line2}</bdi>
                  </>
                ) : null}
                <br />
                <bdi>{formatCityLine(address)}</bdi>
                <br />
                {getCountryName(address.country, locale)}
              </address>
            ) : (
              <bdi>{order.email}</bdi>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <dt className="text-xs text-neutral-500">
              {t("packingSlip.orderDate")}
            </dt>
            <dd>
              <PackingSlipDate
                date={order.paidAt ?? order.createdAt}
                locale={locale}
              />
            </dd>
          </div>
          {order.shippingRateName ? (
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-neutral-500">
                {t("packingSlip.shippingMethod")}
              </dt>
              <dd>
                <bdi>{order.shippingRateName}</bdi>
              </dd>
            </div>
          ) : null}
        </div>
      </dl>

      <div className="-mx-1 overflow-x-auto rounded-sm px-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none print:mx-0 print:overflow-visible print:px-0">
        <table
          className={cn(
            "w-full border-collapse print:min-w-0",
            showPrices && "min-w-120",
          )}
        >
          <caption className="sr-only">
            {t("packingSlip.itemCount", { count: itemCount })}
          </caption>
          <thead>
            <tr className="border-b border-neutral-200 text-xs text-neutral-500">
              <th scope="col" className="pb-2 text-start font-normal">
                {t("packingSlip.item")}
              </th>
              <th scope="col" className="w-16 pb-2 text-end font-normal">
                {t("packingSlip.quantity")}
              </th>
              {showPrices ? (
                <>
                  <th scope="col" className="w-28 pb-2 text-end font-normal">
                    {t("packingSlip.price")}
                  </th>
                  <th scope="col" className="w-28 pb-2 text-end font-normal">
                    {t("packingSlip.total")}
                  </th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr
                key={item.id}
                className="break-inside-avoid border-b border-neutral-200 align-top"
              >
                <td className="py-3 pe-4">
                  <bdi className="font-medium">{item.productName}</bdi>
                  {item.variantName ? (
                    <span className="block text-neutral-600">
                      <VariantName name={item.variantName} />
                    </span>
                  ) : null}
                  {item.sku ? (
                    <span className="block font-mono text-xs text-neutral-500">
                      <bdi dir="ltr">{item.sku}</bdi>
                    </span>
                  ) : null}
                </td>
                <td className="py-3 text-end font-mono font-medium tabular-nums">
                  {item.quantity}
                </td>
                {showPrices ? (
                  <>
                    <td className="py-3 text-end font-mono tabular-nums">
                      <bdi>{price(item.unitPrice)}</bdi>
                    </td>
                    <td className="py-3 text-end font-mono tabular-nums">
                      <bdi>{price(item.unitPrice * item.quantity)}</bdi>
                    </td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-medium">
              <td className="pt-3">
                {t("packingSlip.itemCount", { count: itemCount })}
              </td>
              <td className="pt-3 text-end font-mono tabular-nums">
                {itemCount}
              </td>
              {showPrices ? <td colSpan={2} /> : null}
            </tr>
            {showPrices
              ? totals.map((row) => (
                  <tr
                    key={row.label}
                    className={row.isTotal ? "font-medium" : "text-neutral-600"}
                  >
                    <td colSpan={3} className="pt-1.5 text-end">
                      {row.label}
                    </td>
                    <td className="pt-1.5 text-end font-mono tabular-nums">
                      <bdi>{row.value}</bdi>
                    </td>
                  </tr>
                ))
              : null}
          </tfoot>
        </table>
      </div>

      <footer className="mt-auto text-center text-xs text-neutral-500">
        {t("packingSlip.thanks", { store: store.name })}
      </footer>
    </article>
  );
}
