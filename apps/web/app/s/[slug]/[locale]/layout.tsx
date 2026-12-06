import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { cn } from "@skateshop/ui/lib/utils";
import { notFound } from "next/navigation";

import { ThemeProvider } from "@/components/theme-provider";
import { fontArabic, fontMono, fontSans } from "@/lib/fonts";
import { getDirection } from "@/lib/locales";
import { getStorefront } from "@/lib/storefront";

export async function generateMetadata({
  params,
}: LayoutProps<"/s/[slug]/[locale]">): Promise<Metadata> {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return {};

  const { name, description } = storefront.store;
  return {
    title: { default: name, template: `%s · ${name}` },
    description,
  };
}

export default async function StoreLayout({
  children,
  params,
}: LayoutProps<"/s/[slug]/[locale]">) {
  const { slug, locale } = await params;
  const storefront = await getStorefront(slug, locale);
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
      </body>
    </html>
  );
}
