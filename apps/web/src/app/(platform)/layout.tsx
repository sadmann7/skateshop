import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { ClerkProvider } from "@clerk/nextjs";
import { SkipNav } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { ThemeProvider } from "@/components/theme-provider";
import { ThemeShortcut } from "@/components/theme-shortcut";
import { fontMono, fontPlatform } from "@/lib/fonts";
import { paymentCopy } from "@/lib/payment-copy";
import { getSiteUrl } from "@/lib/site";

export const instant = false;

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: { default: "Skateshop", template: "%s · Skateshop" },
  description: paymentCopy.description,
  openGraph: { siteName: "Skateshop", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "font-sans antialiased",
        fontPlatform.variable,
        fontMono.variable,
      )}
    >
      <body>
        <SkipNav />
        <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up">
          <ThemeProvider storageKey="platform-theme">
            <ThemeShortcut />
            {children}
          </ThemeProvider>
        </ClerkProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
