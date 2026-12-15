import { Familjen_Grotesk, IBM_Plex_Mono } from "next/font/google";

// Apart from fonts.ts, since a route preloads every font declared in the modules it imports.

export const fontLanding = Familjen_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-landing",
});

export const fontLandingMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-landing-mono",
});
