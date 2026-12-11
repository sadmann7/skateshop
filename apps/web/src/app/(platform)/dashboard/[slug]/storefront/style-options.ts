import type {
  StoreAccentStrength,
  StoreBodyFont,
  StoreColorMode,
  StoreHeadingFont,
  StoreStyle,
} from "@/lib/store-styles";

import { fontArchivo, fontInstrumentSerif, fontNewsreader } from "@/lib/fonts";

export const styleOptions: Record<
  StoreStyle,
  {
    name: string;
    description: string;
    sampleClassName: string;
    swatchClassName: string;
  }
> = {
  plain: {
    name: "Plain",
    description: "Geist, soft corners. The default for new stores.",
    sampleClassName: "rounded-[8px] font-semibold",
    swatchClassName: "rounded-[3px]",
  },
  workshop: {
    name: "Workshop",
    description: "Archivo capitals, tight corners, bold accent.",
    sampleClassName: `${fontArchivo.className} rounded-[2px] font-extrabold uppercase`,
    swatchClassName: "rounded-[1px]",
  },
  zine: {
    name: "Zine",
    description: "Instrument Serif headings, square corners, quiet accent.",
    sampleClassName: `${fontInstrumentSerif.className} rounded-none font-normal`,
    swatchClassName: "rounded-none",
  },
  soft: {
    name: "Soft",
    description: "Geist, round tiles, pill buttons, tinted cover.",
    sampleClassName: "rounded-[12px] font-semibold",
    swatchClassName: "rounded-full",
  },
};

export const strengthOptions: Record<StoreAccentStrength, string> = {
  subtle: "Subtle",
  standard: "Standard",
  bold: "Bold",
  tint: "Tint",
};

interface FontOption {
  name: string;
  kind: string;
  sampleClassName: string;
}

export const headingFontOptions: Record<StoreHeadingFont, FontOption> = {
  geist: { name: "Geist", kind: "Sans", sampleClassName: "font-sans" },
  instrument_serif: {
    name: "Instrument Serif",
    kind: "Serif",
    sampleClassName: fontInstrumentSerif.className,
  },
  geist_mono: {
    name: "Geist Mono",
    kind: "Mono",
    sampleClassName: "font-mono",
  },
  archivo: {
    name: "Archivo",
    kind: "Display · headings only",
    sampleClassName: `${fontArchivo.className} font-extrabold uppercase`,
  },
};

export const bodyFontOptions: Record<StoreBodyFont, FontOption> = {
  geist: { name: "Geist", kind: "Sans", sampleClassName: "font-sans" },
  newsreader: {
    name: "Newsreader",
    kind: "Serif for reading",
    sampleClassName: fontNewsreader.className,
  },
  geist_mono: {
    name: "Geist Mono",
    kind: "Mono",
    sampleClassName: "font-mono",
  },
};

export const colorModeOptions: Record<StoreColorMode, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};
