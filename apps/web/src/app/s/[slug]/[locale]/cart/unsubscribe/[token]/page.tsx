import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import type { Storefront } from "@/lib/storefront";

import { StoreHeader } from "@/components/store-header";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";

import { StopReminders } from "./stop-reminders";

type UnsubscribePageProps =
  PageProps<"/s/[slug]/[locale]/cart/unsubscribe/[token]">;

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return {
    title: t("cartReminders.title"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function UnsubscribePage({
  params,
}: UnsubscribePageProps) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  return (
    <>
      <StoreHeader storefront={storefront} alternates={{}} />
      <Suspense
        fallback={
          <main
            id={MAIN_CONTENT_ID}
            className="mx-auto min-h-96 w-full max-w-164 bg-(--s-background)"
            aria-busy="true"
          />
        }
      >
        <UnsubscribeContent storefront={storefront} params={params} />
      </Suspense>
    </>
  );
}

async function UnsubscribeContent({
  storefront,
  params,
}: Pick<UnsubscribePageProps, "params"> & { storefront: Storefront }) {
  const { locale, token } = await params;
  const t = getTranslator(storefront.locale);
  const store = storefront.store.name;

  return (
    <StopReminders
      slug={storefront.store.slug}
      locale={locale}
      token={token}
      storeHref={storefront.href()}
      labels={{
        title: t("cartReminders.title"),
        intro: t("cartReminders.intro", { store }),
        action: t("cartReminders.action"),
        done: t("cartReminders.done"),
        doneIntro: t("cartReminders.doneIntro", { store }),
        invalid: t("cartReminders.invalid"),
        keepShopping: t("cartReminders.keepShopping"),
        network: t("cart.network"),
      }}
    />
  );
}
