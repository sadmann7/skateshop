import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { cn } from "@skateshop/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { notFound } from "next/navigation";

import { ThemeProvider } from "@/components/theme-provider";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { fontArabic, fontMono, fontSans } from "@/lib/fonts";
import { getDirection } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import { demoStoreSlug } from "@/lib/site";
import { placeholderStoreSlug } from "@/lib/storefront";
import { defaultLocaleSegment, getStoreBaseUrl } from "@/lib/tenancy";

export function generateStaticParams() {
  // Builds without a database, such as CI, prerender a placeholder that never reads it.
  const slugs = process.env.DATABASE_URL
    ? [demoStoreSlug, "rayo"]
    : [placeholderStoreSlug];
  return slugs.map((slug) => ({
    slug,
    locale: defaultLocaleSegment,
  }));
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
        <ThemeProvider>{children}</ThemeProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
