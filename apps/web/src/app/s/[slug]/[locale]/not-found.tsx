import { Main } from "@skateshop/ui/components/main";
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
        hasLanguagePrompt={false}
      />
      <Main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex w-full max-w-360 flex-col items-start gap-4 px-4 py-16 md:px-6 md:py-24 lg:px-12"
      >
        <h1 className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) md:text-[32px]/10">
          {t("store.notFound")}
        </h1>
        <p className="max-w-xl text-base/6 text-pretty text-(--s-body) rtl:leading-7">
          {t("store.notFoundText")}
        </p>
        <Link
          href={storefront.href()}
          className="text-sm/5 text-(--s-foreground) underline underline-offset-4 transition-colors hover:text-(--s-body)"
        >
          {t("store.backToStore")}
        </Link>
      </Main>
    </>
  );
}
