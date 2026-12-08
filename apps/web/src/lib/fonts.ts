import { Geist, Geist_Mono, IBM_Plex_Sans_Arabic } from "next/font/google";

export const fontPlatform = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
});

export const fontStore = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--s-font-sans",
});

export const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const fontArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--s-font-arabic",
  preload: false,
});
