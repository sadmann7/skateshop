import "@skateshop/ui/globals.css";
import type { Metadata } from "next";

import { ClerkProvider } from "@clerk/nextjs";
import { cn } from "@skateshop/ui/lib/utils";
import { Geist, Geist_Mono } from "next/font/google";

import { ThemeProvider } from "@/components/theme-provider";
import { getSiteUrl } from "@/lib/site";

const fontSans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: { default: "Skateshop", template: "%s · Skateshop" },
  description: "Open source multi-store commerce on Next.js and Stripe.",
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
        fontSans.variable,
        fontMono.variable,
      )}
    >
      <body>
        <ClerkProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
