import "@skateshop/ui/globals.css";
import type { Metadata } from "next";
import type { CSSProperties } from "react";

import { cn } from "@skateshop/ui/lib/utils";
import { Geist, Geist_Mono, IBM_Plex_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";

import { ThemeProvider } from "@/components/theme-provider";
import { getDirection } from "@/lib/locales";
import { getStorefront } from "@/lib/storefront";

const fontSans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const fontArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});

// Geist has no Arabic letters, so only those fall through to Plex. The generated
// fallback faces map every character to Arial, so Geist's goes last and Plex's is left out.
const [sansFamily, sansFallback] = fontSans.style.fontFamily.split(", ");
const [arabicFamily] = fontArabic.style.fontFamily.split(", ");
const arabicFontStack = {
  "--font-sans": `${sansFamily}, ${arabicFamily}, ${sansFallback}`,
} as CSSProperties;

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
        fontSans.variable,
        fontMono.variable,
      )}
      style={storefront.locale === "ar" ? arabicFontStack : undefined}
    >
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
