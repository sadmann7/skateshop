import type { Metadata } from "next";

import { getCheckoutStore, getOrderBySession } from "@skateshop/db/checkout";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { syncCheckoutSession } from "@/lib/checkout-sync";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getStorefront } from "@/lib/storefront";

type CheckoutPageProps = PageProps<"/s/[slug]/[locale]/checkout">;

export async function generateMetadata({
  params,
}: CheckoutPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return { title: t("checkout.summary"), robots: { index: false } };
}

async function loadOrder(storeId: string, sessionId: string) {
  const db = getDb();
  const order = await getOrderBySession(db, storeId, sessionId);
  if (order?.status !== "pending") return order;

  const store = await getCheckoutStore(db, storeId);
  if (!store?.stripeAccountId) return order;
  try {
    await syncCheckoutSession(store.stripeAccountId, sessionId);
  } catch (error) {
    console.error("Could not check the checkout session with Stripe", error);
    return order;
  }
  return getOrderBySession(db, storeId, sessionId);
}

export default async function CheckoutPage({
  params,
  searchParams,
}: CheckoutPageProps) {
  const { slug, locale } = await params;
  const { session_id: sessionId } = await searchParams;
  const storefront = await getStorefront(slug, locale);
  if (!storefront || typeof sessionId !== "string") notFound();

  const order = await loadOrder(storefront.store.id, sessionId);
  if (!order) notFound();

  const t = getTranslator(storefront.locale);
  const price = (amount: number) =>
    formatPrice(amount, order.currency, storefront.locale);
  const status =
    order.status === "pending"
      ? "pending"
      : order.status === "canceled"
        ? "canceled"
        : "paid";

  return (
    <>
      <StoreHeader storefront={storefront} alternates={{}} />
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            {t(`checkout.${status}.title`)}
          </h1>
          <p className="max-w-prose text-muted-foreground">
            {status === "paid" && order.email
              ? t("checkout.paid.bodyWithEmail", { email: order.email })
              : t(`checkout.${status}.body`)}
          </p>
        </div>
        {status === "canceled" ? null : (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium">{t("checkout.summary")}</h2>
            <ul className="flex flex-col divide-y rounded-lg border">
              {order.items.map((item) => (
                <li
                  key={`${item.productName}-${item.variantName}`}
                  className="flex items-center justify-between gap-4 px-4 py-3"
                >
                  <span>
                    <bdi>{item.productName}</bdi>
                    <span className="text-muted-foreground">
                      {" · "}
                      <bdi>{item.variantName}</bdi>
                      {item.quantity > 1 ? ` × ${item.quantity}` : null}
                    </span>
                  </span>
                  <span className="text-sm">
                    {price(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-4 px-4 py-3 font-medium">
                <span>{t("checkout.total")}</span>
                <span>{price(order.total)}</span>
              </li>
            </ul>
          </section>
        )}
        <Link
          href={storefront.href()}
          className="text-sm underline underline-offset-4"
        >
          {t("checkout.backToStore")}
        </Link>
      </main>
    </>
  );
}
