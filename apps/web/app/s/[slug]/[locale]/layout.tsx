import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { cn } from "@skateshop/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { notFound } from "next/navigation";

import { CartProvider } from "@/components/cart-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { fontArabic, fontMono, fontSans } from "@/lib/fonts";
import { getDirection } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import { placeholderStoreSlug } from "@/lib/storefront";
import { defaultLocaleSegment, getStoreBaseUrl } from "@/lib/tenancy";

// Real stores stay unlisted, so their first visit renders before streaming
// and a missing product or an old slug can still answer 404 or 308.
export function generateStaticParams() {
  return [{ slug: placeholderStoreSlug, locale: defaultLocaleSegment }];
}

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const baseUrl = getStoreBaseUrl(storefront.store.slug);
  const { name, description } = storefront.store;
  return {
    metadataBase: URL.canParse(baseUrl) ? new URL(baseUrl) : undefined,
    title: { default: name, template: `%s · ${name}` },
    description,
    icons: { icon: storefront.href("/meta/icon") },
    openGraph: {
      siteName: name,
      type: "website",
      images: { url: storefront.href("/meta/og"), ...ogSize },
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function StoreLayout({
  children,
}: LayoutProps<"/s/[slug]/[locale]">) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  return (
    <html
      lang={storefront.locale}
      dir={getDirection(storefront.locale)}
      suppressHydrationWarning
      className={cn(
        "font-sans antialiased",
        storefront.locale === "ar" ? fontArabic.variable : fontSans.variable,
        fontMono.variable,
      )}
    >
      <body>
        <ThemeProvider>
          <CartProvider>{children}</CartProvider>
        </ThemeProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
