import type { GiftCardListItem } from "@skateshop/db/gift-cards";

import { maskGiftCardCode } from "@skateshop/db/gift-cards";
import { cn } from "@skateshop/ui/lib/utils";
import { ChevronRightIcon, GiftIcon } from "lucide-react";
import Link from "next/link";

import { formatPrice } from "@/lib/format";
import {
  getGiftCardStatus,
  type GiftCardStatus,
  giftCardStatusLabels,
} from "@/lib/gift-cards";

import { OrderDate } from "../orders/order-date";

export const giftCardStatusDots: Record<GiftCardStatus, string> = {
  active: "bg-success",
  spent: "bg-muted-foreground",
  disabled: "bg-warning",
};

export const giftCardGrid =
  "sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_8.5rem_6rem_6rem_1rem]";

interface GiftCardListProps {
  slug: string;
  cards: GiftCardListItem[];
  now: Date;
}

export function GiftCardList({ slug, cards, now }: GiftCardListProps) {
  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <GiftIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex max-w-sm flex-col gap-1">
          <h2 className="text-sm font-medium text-foreground">
            No gift cards sold yet
          </h2>
          <p className="text-sm leading-5 text-muted-foreground">
            Each card buyers pay for shows here with its balance and every order
            it paid toward.
          </p>
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby="gift-card-list-heading">
      <h2 id="gift-card-list-heading" className="sr-only">
        Gift cards
      </h2>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div
          aria-hidden="true"
          className={cn(
            "hidden h-9 items-center gap-4 border-b px-4 text-xs text-muted-foreground sm:grid",
            giftCardGrid,
          )}
        >
          <span>Code</span>
          <span>Recipient</span>
          <span className="text-end">Balance</span>
          <span>Status</span>
          <span>Bought</span>
          <span />
        </div>
        <ul className="flex flex-col divide-y">
          {cards.map((card) => {
            const status = getGiftCardStatus(card);
            return (
              <li
                key={card.id}
                className={cn(
                  "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-muted/50 sm:py-2.5",
                  giftCardGrid,
                )}
              >
                <Link
                  href={`/dashboard/${slug}/gift-cards/${card.id}`}
                  className={cn(
                    "font-mono text-[0.8125rem] leading-5 font-medium whitespace-nowrap after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset",
                    status === "active"
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {maskGiftCardCode(card.code)}
                </Link>
                <span className="col-start-1 min-w-0 truncate text-[0.8125rem] leading-5 text-muted-foreground sm:col-start-auto">
                  <bdi>{card.recipientName ?? card.recipientEmail ?? "—"}</bdi>
                </span>
                <span className="col-start-2 row-start-2 text-end font-mono text-[0.8125rem] leading-5 whitespace-nowrap text-muted-foreground tabular-nums sm:col-start-auto sm:row-start-auto">
                  <span className="text-foreground">
                    {formatPrice(card.balance, card.currency, "en")}
                  </span>
                  <span className="sr-only"> left of </span>
                  <span aria-hidden="true"> / </span>
                  {formatPrice(card.initialAmount, card.currency, "en")}
                </span>
                <span className="col-start-2 row-start-1 inline-flex items-center gap-1.5 justify-self-end text-[0.8125rem] leading-4 text-muted-foreground sm:col-start-auto sm:row-start-auto sm:justify-self-start">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      giftCardStatusDots[status],
                    )}
                  />
                  {giftCardStatusLabels[status]}
                </span>
                <span className="hidden text-[0.8125rem] leading-4 text-muted-foreground sm:block">
                  {card.activatedAt ? (
                    <OrderDate date={card.activatedAt} now={now} />
                  ) : null}
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="hidden size-3.5 shrink-0 text-muted-foreground sm:block rtl:rotate-180"
                />
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
