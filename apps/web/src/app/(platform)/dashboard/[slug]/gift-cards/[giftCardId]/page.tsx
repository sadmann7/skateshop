import type { Metadata } from "next";

import {
  getGiftCard,
  type GiftCardDetail,
  maskGiftCardCode,
} from "@skateshop/db/gift-cards";
import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getGiftCardStatus, giftCardStatusLabels } from "@/lib/gift-cards";
import { formatOrderNumber, isOrderId } from "@/lib/orders";
import { requireStoreAccess } from "@/lib/store-access";

import { OrderDate } from "../../orders/order-date";
import { Skeleton } from "../../skeleton";
import { setGiftCardDisabledAction } from "../actions";
import { DisableButton } from "../disable-button";
import { giftCardStatusDots } from "../gift-card-list";

export const metadata: Metadata = { title: "Gift card" };

type GiftCardPageProps = PageProps<"/dashboard/[slug]/gift-cards/[giftCardId]">;

type HistoryEntry = GiftCardDetail["history"][number];

function describeEntry(entry: HistoryEntry) {
  const order = entry.orderId ? formatOrderNumber(entry.orderId) : null;
  switch (entry.kind) {
    case "issued":
      return order ? `Bought in order ${order}` : "Issued";
    case "redeemed":
      if (!order) return "Spent";
      return entry.orderStatus === "pending"
        ? `Held while order ${order} is paid`
        : `Spent on order ${order}`;
    case "released":
      return order
        ? `Returned when order ${order} wasn't paid`
        : "Returned from an unpaid checkout";
    case "restored":
      return order
        ? `Put back after order ${order} was refunded`
        : "Put back after a refund";
    case "voided":
      return "Taken off after the purchase was refunded";
  }
}

export default function GiftCardPage({ params }: GiftCardPageProps) {
  return (
    <Suspense
      fallback={
        <Main
          aria-busy="true"
          className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8"
        >
          <div className="flex flex-col gap-3">
            <nav
              aria-label="Breadcrumb"
              className="flex h-8 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
            >
              <Link
                href="../gift-cards"
                className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Gift cards
              </Link>
              <span aria-hidden="true">/</span>
            </nav>
            <Skeleton className="h-7 w-40" />
          </div>
          <Skeleton className="h-48 w-full rounded-xl" />
        </Main>
      }
    >
      <GiftCardDetailView params={params} />
    </Suspense>
  );
}

async function GiftCardDetailView({
  params,
}: Pick<GiftCardPageProps, "params">) {
  const { slug, giftCardId } = await params;
  const store = await requireStoreAccess(slug, "giftCards");
  if (!isOrderId(giftCardId)) notFound();
  const card = await getGiftCard(await getDb(), store.id, giftCardId);
  if (!card) notFound();

  const now = new Date();
  const status = getGiftCardStatus(card);
  const money = (amount: number) => formatPrice(amount, card.currency, "en");
  const sectionHeading =
    "flex h-7.5 items-center text-[0.8125rem] font-medium text-foreground";
  const spent = card.initialAmount - card.balance;

  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <nav
          aria-label="Breadcrumb"
          className="flex h-8 min-w-0 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
        >
          <Link
            href={`/dashboard/${store.slug}/gift-cards`}
            className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Gift cards
          </Link>
          <span aria-hidden="true">/</span>
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col items-start gap-1">
            <h1 className="font-mono text-xl leading-7 font-medium tracking-[-0.02em] text-foreground">
              {maskGiftCardCode(card.code)}
            </h1>
            <p className="inline-flex items-center gap-1.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  giftCardStatusDots[status],
                )}
              />
              {giftCardStatusLabels[status]} · {money(card.balance)} left of{" "}
              {money(card.initialAmount)}
            </p>
          </div>
          <DisableButton
            isDisabled={Boolean(card.disabledAt)}
            action={setGiftCardDisabledAction.bind(
              null,
              store.slug,
              card.id,
              !card.disabledAt,
            )}
          />
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
        <section
          aria-labelledby="gift-card-history-heading"
          className="flex min-w-0 flex-col lg:pe-10"
        >
          <h2 id="gift-card-history-heading" className={sectionHeading}>
            History
          </h2>
          <ol className="flex flex-col">
            {card.history.map((entry) => (
              <li
                key={entry.id}
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-border py-2 text-[0.8125rem] leading-4.5 sm:min-h-9"
              >
                <span className="min-w-0 flex-1 text-foreground">
                  {entry.orderId && entry.kind !== "voided" ? (
                    <Link
                      href={`/dashboard/${store.slug}/orders/${entry.orderId}`}
                      className="rounded-sm underline-offset-2 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {describeEntry(entry)}
                    </Link>
                  ) : (
                    describeEntry(entry)
                  )}
                </span>
                <span className="text-muted-foreground">
                  <OrderDate date={entry.createdAt} now={now} withTime />
                </span>
                <span
                  className={cn(
                    "w-24 text-end font-mono whitespace-nowrap tabular-nums",
                    entry.amount > 0
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {entry.amount > 0 ? "+" : "−"}
                  {money(Math.abs(entry.amount))}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <aside
          aria-label="Gift card details"
          className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
        >
          <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Balance
              </dt>
              <dd className="flex flex-col gap-0.5">
                <span className="font-mono font-medium text-foreground tabular-nums">
                  {money(card.balance)}
                </span>
                <span className="text-xs leading-4 text-muted-foreground">
                  {money(spent)} spent of {money(card.initialAmount)}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Recipient
              </dt>
              <dd className="flex flex-col gap-0.5 text-foreground">
                {card.recipientName ? <bdi>{card.recipientName}</bdi> : null}
                {card.recipientEmail ? (
                  <span className="break-all text-muted-foreground">
                    {card.recipientEmail}
                  </span>
                ) : null}
                {!card.recipientName && !card.recipientEmail ? "—" : null}
              </dd>
            </div>
            {card.senderName ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  From
                </dt>
                <dd className="text-foreground">
                  <bdi>{card.senderName}</bdi>
                </dd>
              </div>
            ) : null}
            {card.message ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Message
                </dt>
                <dd className="whitespace-pre-line text-foreground">
                  <bdi>{card.message}</bdi>
                </dd>
              </div>
            ) : null}
            {card.orderId ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Bought in
                </dt>
                <dd>
                  <Link
                    href={`/dashboard/${store.slug}/orders/${card.orderId}`}
                    className="rounded-sm font-mono text-foreground underline-offset-2 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {formatOrderNumber(card.orderId)}
                  </Link>
                </dd>
              </div>
            ) : null}
            {card.disabledAt ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Disabled
                </dt>
                <dd className="text-foreground">
                  <OrderDate date={card.disabledAt} now={now} withTime />
                  <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                    Buyers can&apos;t use it until you turn it back on.
                  </p>
                </dd>
              </div>
            ) : null}
          </dl>
        </aside>
      </div>
    </Main>
  );
}
