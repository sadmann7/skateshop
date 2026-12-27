import "@skateshop/ui/globals.css";
import "./storefront.css";
import type { Metadata } from "next";

import { SkipNav } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { notFound } from "next/navigation";

import { CartProvider } from "@/components/cart-provider";
import { DemoStoreBanner } from "@/components/demo-store-banner";
import { StoreFooter } from "@/components/store-footer";
import { StoreSystemTheme } from "@/components/store-theme";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { fontArabic, fontMono, fontStore, storeStyleFonts } from "@/lib/fonts";
import { getTranslator } from "@/lib/i18n";
import { getDirection } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import { getStoreThemeStyle, hasStoreAccent } from "@/lib/store-branding";
import {
  getStoreForcedTheme,
  getStoreStyleAttributes,
  resolveStoreStyle,
} from "@/lib/store-styles";
import { placeholderStoreSlug } from "@/lib/storefront";
import { defaultLocaleSegment } from "@/lib/tenancy";

// Real stores stay unlisted, so their first visit renders before streaming
// and a missing product or an old slug can still answer 404 or 308.
export function generateStaticParams() {
  return [{ slug: placeholderStoreSlug, locale: defaultLocaleSegment }];
}

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const { name, description } = storefront.store;
  const iconUrl = storefront.href("/meta/icon");
  const ogUrl = storefront.href("/meta/og");
  return {
    metadataBase: storefront.origin ? new URL(storefront.origin) : undefined,
    title: { default: name, template: `%s · ${name}` },
    description,
    icons: { icon: iconUrl, apple: iconUrl },
    openGraph: {
      siteName: name,
      type: "website",
      images: { url: ogUrl, ...ogSize, alt: name },
    },
    twitter: { card: "summary_large_image", images: [ogUrl] },
  };
}

export default async function StoreLayout({
  children,
}: LayoutProps<"/s/[slug]/[locale]">) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const t = getTranslator(storefront.locale);
  const { store } = storefront;
  const themeStyle = getStoreThemeStyle(store.accentColor, store.baseColor);
  const style = resolveStoreStyle(store);
  const forcedTheme = getStoreForcedTheme(style.colorMode);

  return (
    <html
      lang={storefront.locale}
      dir={getDirection(storefront.locale)}
      data-surface="store"
      {...getStoreStyleAttributes(style, hasStoreAccent(store.accentColor))}
      style={
        forcedTheme ? { ...themeStyle, colorScheme: forcedTheme } : themeStyle
      }
      suppressHydrationWarning
      className={cn(
        "font-sans antialiased",
        forcedTheme,
        fontStore.variable,
        storefront.locale === "ar" && fontArabic.variable,
        fontMono.variable,
        storeStyleFonts.map((font) => font.variable),
      )}
    >
      <body>
        {forcedTheme ? null : <StoreSystemTheme />}
        <SkipNav>{t("store.skipToContent")}</SkipNav>
        <CartProvider opensSheetOnAdd={store.cartBehavior === "sheet"}>
          <div className="flex min-h-dvh flex-col">
            <DemoStoreBanner storefront={storefront} />
            <div className="flex flex-1 flex-col">{children}</div>
            <StoreFooter storefront={storefront} />
          </div>
        </CartProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
