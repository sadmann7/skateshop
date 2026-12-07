import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Link from "next/link";

import { StoreHeader } from "@/components/store-header";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import { mapLocalePaths } from "@/lib/storefront";

export default async function StoreNotFound() {
  const storefront = await getCurrentStorefront();
  if (!storefront) return null;

  const t = getTranslator(storefront.locale);
  const homePaths = Object.fromEntries(
    storefront.locales.map((locale) => [locale, ""]),
  );

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={mapLocalePaths(homePaths, storefront.href)}
      />
      <main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex max-w-6xl scroll-mt-24 flex-col items-start gap-4 px-4 py-16 sm:px-6 sm:py-24"
      >
        <h1 className="text-4xl leading-none font-extrabold tracking-[-0.03em] text-balance font-stretch-expanded sm:text-6xl">
          {t("store.notFound")}
        </h1>
        <p className="max-w-xl text-lg text-pretty text-muted-foreground">
          {t("store.notFoundText")}
        </p>
        <Link
          href={storefront.href()}
          className="text-sm font-medium underline underline-offset-4 transition-colors hover:text-muted-foreground"
        >
          {t("store.backToStore")}
        </Link>
      </main>
    </>
  );
}
