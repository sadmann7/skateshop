import type { Locale } from "@/lib/locales";

export type LocalizedText = Record<Locale, string>;

export interface LandingProduct {
  id: string;
  name: LocalizedText;
  price: number;
  stock: number;
  image: string | null;
}

export interface Goods {
  id: string;
  label: string;
  headline: string;
  description: LocalizedText;
  products: [LandingProduct, LandingProduct, LandingProduct];
}

export const landingCurrency = "usd";

export const goodsPresets: [Goods, ...Goods[]] = [
  {
    id: "pottery",
    label: "Pottery",
    headline: "Made on the wheel, used every day.",
    description: {
      en: "Glazed stoneware. Makes six cups.",
      es: "Gres esmaltado. Para seis tazas.",
      de: "Glasiertes Steinzeug. Für sechs Tassen.",
      ar: "خزف حجري مزجج. يكفي لستة أكواب.",
    },
    products: [
      {
        id: "striped-mug",
        name: {
          en: "Striped mug",
          es: "Taza de rayas",
          de: "Gestreifte Tasse",
          ar: "كوب مخطط",
        },
        price: 2800,
        stock: 9,
        image: "/images/landing/mug.webp",
      },
      {
        id: "teapot",
        name: {
          en: "Blue teapot",
          es: "Tetera azul",
          de: "Blaue Teekanne",
          ar: "إبريق شاي أزرق",
        },
        price: 6400,
        stock: 3,
        image: "/images/landing/teapot.webp",
      },
      {
        id: "bottle-vase",
        name: {
          en: "Bottle vase",
          es: "Jarrón botella",
          de: "Flaschenvase",
          ar: "مزهرية",
        },
        price: 4500,
        stock: 12,
        image: "/images/landing/bottle-vase.webp",
      },
    ],
  },
  {
    id: "plants",
    label: "Plants",
    headline: "Small plants for bright windows.",
    description: {
      en: "Water it every two weeks. Likes a bright window.",
      es: "Riégala cada dos semanas. Le gusta la luz.",
      de: "Alle zwei Wochen gießen. Mag es hell.",
      ar: "تُسقى كل أسبوعين. تحب الضوء.",
    },
    products: [
      {
        id: "aloe",
        name: { en: "Aloe", es: "Aloe", de: "Aloe", ar: "صبار الألوة" },
        price: 1800,
        stock: 14,
        image: "/images/landing/aloe.webp",
      },
      {
        id: "haworthia",
        name: {
          en: "Zebra plant",
          es: "Planta cebra",
          de: "Zebra-Haworthie",
          ar: "نبتة الزيبرا",
        },
        price: 2200,
        stock: 4,
        image: "/images/landing/haworthia.webp",
      },
      {
        id: "cactus",
        name: {
          en: "Round cactus",
          es: "Cactus redondo",
          de: "Kugelkaktus",
          ar: "صبار كروي",
        },
        price: 1500,
        stock: 8,
        image: "/images/landing/cactus.webp",
      },
    ],
  },
  {
    id: "skateboards",
    label: "Skateboards",
    headline: "Decks pressed for street.",
    description: {
      en: "22 inches long. Ready to ride.",
      es: "22 pulgadas de largo. Lista para rodar.",
      de: "22 Zoll lang. Fertig montiert.",
      ar: "طوله 22 إنشًا. جاهز للركوب.",
    },
    products: [
      {
        id: "classic-deck",
        name: {
          en: "Classic Deck",
          es: "Tabla clásica",
          de: "Classic Deck",
          ar: "لوح كلاسيكي",
        },
        price: 5999,
        stock: 12,
        image: "/images/seed/kickflip/classic-deck-1.webp",
      },
      {
        id: "cruiser",
        name: {
          en: 'Cruiser 22"',
          es: 'Cruiser 22"',
          de: 'Cruiser 22"',
          ar: "كروزر 22 إنش",
        },
        price: 8999,
        stock: 3,
        image: "/images/seed/kickflip/cruiser-complete-22-1.webp",
      },
      {
        id: "pro-deck",
        name: {
          en: "Pro Deck",
          es: "Tabla pro",
          de: "Pro Deck",
          ar: "لوح برو",
        },
        price: 6999,
        stock: 14,
        image: "/images/seed/kickflip/pro-deck-1.webp",
      },
    ],
  },
];

const stripePercent = 0.029;
const stripeFixed = 30;

// Stripe's US price for an online card payment.
export function getStripeFee(amount: number) {
  return Math.round(amount * stripePercent) + stripeFixed;
}

export const ownPriceDefault = 3000;
const ownPriceMin = 50;
const ownPriceMax = 999_999;

export function parseOwnPrice(text: string) {
  const amount = text
    .replace(/[$\s]/g, "")
    .replace(/,(\d{1,2})$/, ".$1")
    .replaceAll(",", "");
  const dollars = Number.parseFloat(amount);
  if (!Number.isFinite(dollars) || dollars <= 0) return ownPriceDefault;
  return Math.min(
    Math.max(Math.round(dollars * 100), ownPriceMin),
    ownPriceMax,
  );
}
