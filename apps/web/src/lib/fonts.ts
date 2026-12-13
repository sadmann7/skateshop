import {
  Archivo,
  Familjen_Grotesk,
  Geist,
  Geist_Mono,
  IBM_Plex_Mono,
  IBM_Plex_Sans_Arabic,
  Instrument_Serif,
  Newsreader,
} from "next/font/google";

export const fontPlatform = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
});

export const fontLanding = Familjen_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-landing",
});

export const fontLandingMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-landing-mono",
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

export const fontStoreMono = Geist_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--s-font-geist-mono",
  preload: false,
});

export const fontArchivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--s-font-archivo",
  preload: false,
});

export const fontInstrumentSerif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  variable: "--s-font-instrument-serif",
  preload: false,
});

export const fontNewsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  variable: "--s-font-newsreader",
  preload: false,
});

export const storeStyleFonts = [
  fontStoreMono,
  fontArchivo,
  fontInstrumentSerif,
  fontNewsreader,
];
