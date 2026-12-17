import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { ClerkProvider } from "@clerk/nextjs";
import { SkipNav } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { ThemeProvider } from "@/components/theme-provider";
import { ThemeShortcut } from "@/components/theme-shortcut";
import { fontMono, fontPlatform } from "@/lib/fonts";
import { getSiteUrl } from "@/lib/site";

export const instant = false;

const heroEnterScript =
  "document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),1500)";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: { default: "Skateshop", template: "%s · Skateshop" },
  description: "Open source multi-store commerce on Next.js and Stripe.",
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
        <script dangerouslySetInnerHTML={{ __html: heroEnterScript }} />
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
