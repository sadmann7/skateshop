import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { cn } from "@skateshop/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { CartProvider } from "@/components/cart-provider";
import { StoreFooter } from "@/components/store-footer";
import { ThemeProvider } from "@/components/theme-provider";
import { fontArabic, fontMono, fontSans } from "@/lib/fonts";
import { getDirection } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import { getStoreThemeStyle } from "@/lib/store-branding";
import { getStorefront } from "@/lib/storefront";
import {
  getDeploymentHostnames,
  getRootDomain,
  getStoreOrigin,
} from "@/lib/tenancy";

export async function generateMetadata({
  params,
}: LayoutProps<"/s/[slug]/[locale]">): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return {};

  const origin = getStoreOrigin(
    (await headers()).get("host") ?? "",
    slug,
    getRootDomain(),
    getDeploymentHostnames(),
  );
  const { name, description } = storefront.store;
  const iconUrl = storefront.href("/meta/icon");
  const ogUrl = storefront.href("/meta/og");
  return {
    metadataBase: origin ? new URL(origin) : undefined,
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
  params,
}: LayoutProps<"/s/[slug]/[locale]">) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();

  const themeStyle = getStoreThemeStyle(storefront.store.accentColor);

  return (
    <html
      lang={storefront.locale}
      dir={getDirection(storefront.locale)}
      data-surface="store"
      suppressHydrationWarning
      className={cn(
        "font-sans antialiased",
        storefront.locale === "ar" ? fontArabic.variable : fontSans.variable,
        fontMono.variable,
      )}
    >
      <body style={themeStyle}>
        <ThemeProvider>
          <CartProvider>
            <div className="flex min-h-dvh flex-col">
              <div className="flex flex-1 flex-col">{children}</div>
              <StoreFooter storefront={storefront} />
            </div>
          </CartProvider>
        </ThemeProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
