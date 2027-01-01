import type { Metadata } from "next";

import { getGiftCardSettings, listGiftCards } from "@skateshop/db/gift-cards";
import { canStoreRole } from "@skateshop/db/store-roles";
import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { requireStoreAccess } from "@/lib/store-access";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { GiftCardList } from "./gift-card-list";
import { GiftCardSettings } from "./gift-card-settings";

export const metadata: Metadata = { title: "Gift cards" };

const description =
  "Cards buyers give as presents. The recipient spends the balance over one or more orders.";

type GiftCardsPageProps = PageProps<"/dashboard/[slug]/gift-cards">;

export default function GiftCardsPage({ params }: GiftCardsPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <Suspense
        fallback={
          <>
            <PageHeader title="Gift cards" description={description} />
            <div aria-busy="true" className="flex flex-col gap-6">
              <Skeleton className="h-40 w-full rounded-xl" />
              <Skeleton className="h-56 w-full rounded-xl" />
            </div>
          </>
        }
      >
        <GiftCards params={params} />
      </Suspense>
    </Main>
  );
}

async function GiftCards({ params }: Pick<GiftCardsPageProps, "params">) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "giftCards");
  const db = await getDb();
  const [settings, cards] = await Promise.all([
    getGiftCardSettings(db, store.id),
    listGiftCards(db, store.id),
  ]);
  const outstanding = cards
    .filter((card) => !card.disabledAt)
    .reduce((sum, card) => sum + card.balance, 0);

  return (
    <>
      <PageHeader
        title="Gift cards"
        description={description}
        actions={
          cards.length > 0 ? (
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              <span className="font-mono font-medium text-foreground tabular-nums">
                {formatPrice(outstanding, store.currency, "en")}
              </span>{" "}
              unspent across{" "}
              {cards.length === 1 ? "1 card" : `${cards.length} cards`}
            </p>
          ) : null
        }
      />
      <GiftCardSettings
        slug={slug}
        currency={store.currency}
        hasGiftCards={settings?.hasGiftCards ?? false}
        amounts={settings?.amounts ?? []}
        canSell={Boolean(store.stripeAccountId)}
        canManagePayments={canStoreRole(store.role, "payments")}
      />
      <GiftCardList slug={slug} cards={cards} now={new Date()} />
    </>
  );
}
