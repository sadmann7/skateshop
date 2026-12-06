import type { NewStore } from "./schema/index.ts";

interface SeedProduct {
  translations: {
    locale: string;
    name: string;
    description: string;
    slug: string;
  }[];
  variants: {
    name: string;
    options?: Record<string, string>;
    sku: string;
    price: number;
    inventory: number;
  }[];
}

interface SeedStore extends Omit<NewStore, "id" | "ownerId"> {
  slug: string;
  products: SeedProduct[];
}

export const demoStores: SeedStore[] = [
  {
    slug: "kickflip",
    name: "Kickflip Supply",
    description:
      "Decks, wheels and hardware for street skating. Ships from Columbus, Ohio.",
    defaultLocale: "en",
    locales: ["en", "es"],
    country: "us",
    currency: "usd",
    accentColor: "#FFC800",
    coverHeadline: {
      en: "Decks pressed for street.",
      es: "Tablas prensadas para la calle.",
    },
    coverTagline: {
      en: "Decks, wheels and hardware for street skating. Ships from Columbus, Ohio.",
      es: "Tablas, ruedas y hardware para patinar en la calle.",
    },
    products: [
      {
        translations: [
          {
            locale: "en",
            name: "Classic Deck",
            description: "Seven-ply maple with a medium concave.",
            slug: "classic-deck",
          },
          {
            locale: "es",
            name: "Tabla clásica",
            description: "Arce de siete capas con cóncavo medio.",
            slug: "tabla-clasica",
          },
        ],
        variants: [
          {
            name: '8.0"',
            options: { width: "8.0" },
            sku: "KF-DECK-80",
            price: 5999,
            inventory: 12,
          },
          {
            name: '8.25"',
            options: { width: "8.25" },
            sku: "KF-DECK-825",
            price: 5999,
            inventory: 20,
          },
          {
            name: '8.5"',
            options: { width: "8.5" },
            sku: "KF-DECK-85",
            price: 6299,
            inventory: 0,
          },
        ],
      },
      {
        translations: [
          {
            locale: "en",
            name: "Street Wheels 52mm",
            description: "Hard urethane for smooth parks and ledges.",
            slug: "street-wheels-52mm",
          },
          {
            locale: "es",
            name: "Ruedas de calle 52 mm",
            description: "Uretano duro para parques lisos y bordillos.",
            slug: "ruedas-de-calle-52mm",
          },
        ],
        variants: [
          {
            name: "99A",
            options: { hardness: "99A" },
            sku: "KF-WHL-52-99",
            price: 3499,
            inventory: 30,
          },
          {
            name: "101A",
            options: { hardness: "101A" },
            sku: "KF-WHL-52-101",
            price: 3499,
            inventory: 15,
          },
        ],
      },
      {
        translations: [
          {
            locale: "en",
            name: "Standard Trucks",
            description: "Forged baseplates with hollow kingpins.",
            slug: "standard-trucks",
          },
          {
            locale: "es",
            name: "Ejes estándar",
            description: "Bases forjadas con pivotes huecos.",
            slug: "ejes-estandar",
          },
        ],
        variants: [
          {
            name: "139",
            options: { axle: "139" },
            sku: "KF-TRK-139",
            price: 6499,
            inventory: 10,
          },
          {
            name: "149",
            options: { axle: "149" },
            sku: "KF-TRK-149",
            price: 6499,
            inventory: 6,
          },
        ],
      },
      {
        translations: [
          {
            locale: "en",
            name: "Grip Tape",
            description: "Coarse grit that stays put.",
            slug: "grip-tape",
          },
          {
            locale: "es",
            name: "Lija",
            description: "Grano grueso que no se despega.",
            slug: "lija",
          },
        ],
        variants: [
          { name: "Standard", sku: "KF-GRIP", price: 999, inventory: 50 },
        ],
      },
    ],
  },
  {
    slug: "rayo",
    name: "Rayo Skate",
    description: "تُشحن من دبي إلى كل الإمارات.",
    defaultLocale: "ar",
    locales: ["ar", "en"],
    country: "ae",
    currency: "aed",
    accentColor: "#1D4ED8",
    coverHeadline: {
      ar: "ألواح صُنعت لدبي.",
      en: "Boards built for Dubai.",
    },
    coverTagline: {
      ar: "تُشحن من دبي إلى كل الإمارات.",
      en: "Ships from Dubai across the UAE.",
    },
    products: [
      {
        translations: [
          {
            locale: "ar",
            name: "لوح البرق",
            description: "لوح من خشب القيقب بسبع طبقات.",
            slug: "لوح-البرق",
          },
          {
            locale: "en",
            name: "Lightning Deck",
            description: "Seven-ply maple deck.",
            slug: "lightning-deck",
          },
        ],
        variants: [
          {
            name: '8.25"',
            options: { width: "8.25" },
            sku: "RY-DECK-825",
            price: 22900,
            inventory: 9,
          },
          {
            name: '8.5"',
            options: { width: "8.5" },
            sku: "RY-DECK-85",
            price: 22900,
            inventory: 4,
          },
        ],
      },
      {
        translations: [
          {
            locale: "ar",
            name: "محامل سريعة",
            description: "محامل فولاذية مع زيت خفيف.",
            slug: "محامل-سريعة",
          },
          {
            locale: "en",
            name: "Fast Bearings",
            description: "Steel bearings with light oil.",
            slug: "fast-bearings",
          },
        ],
        variants: [
          { name: "Set of 8", sku: "RY-BRG-8", price: 9900, inventory: 25 },
        ],
      },
    ],
  },
];
