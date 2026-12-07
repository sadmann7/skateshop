function seedPhoto(key: string, size: number) {
  return { url: `/images/seed/${key}-1.webp`, width: size, height: size };
}

import type { PreviewStore } from "./store-preview";

export const kickflipPreview: PreviewStore = {
  name: "Kickflip Supply",
  locale: "en",
  languageName: "English",
  currency: "usd",
  accentColor: "#ffc800",
  accentInk: "#171717",
  headline: "Decks pressed for street.",
  tagline:
    "Decks, wheels and hardware for street skating. Ships from Columbus, Ohio.",
  products: [
    {
      name: "Classic Deck",
      price: 5999,
      image: seedPhoto("kickflip/classic-deck", 1200),
    },
    {
      name: 'Cruiser Complete 22"',
      price: 8999,
      image: seedPhoto("kickflip/cruiser-complete-22", 1200),
      note: "4 left",
    },
    {
      name: "Street Wheels 52mm",
      price: 3499,
      image: seedPhoto("kickflip/street-wheels-52mm", 1024),
    },
    {
      name: "Cruiser Wheels 60mm",
      price: 3999,
      image: seedPhoto("kickflip/cruiser-wheels-60mm", 1024),
    },
  ],
};

export const rayoPreviews: PreviewStore[] = [
  {
    name: "Rayo Skate",
    locale: "ar",
    languageName: "العربية",
    currency: "aed",
    accentColor: "#1d4ed8",
    accentInk: "#ffffff",
    headline: "ألواح صُنعت لدبي.",
    tagline: "تُشحن من دبي إلى كل الإمارات.",
    products: [
      {
        name: "لوح كروزر 27 إنش",
        price: 34900,
        image: seedPhoto("rayo/cruiser-complete-27", 1200),
      },
      {
        name: "عجلات الشارع 54 مم",
        price: 16500,
        image: seedPhoto("rayo/street-wheels-54mm", 1023),
      },
    ],
  },
  {
    name: "Rayo Skate",
    locale: "en",
    languageName: "English",
    currency: "aed",
    accentColor: "#1d4ed8",
    accentInk: "#ffffff",
    headline: "Boards built for Dubai.",
    tagline: "Ships from Dubai across the UAE.",
    products: [
      {
        name: 'Cruiser Complete 27"',
        price: 34900,
        image: seedPhoto("rayo/cruiser-complete-27", 1200),
      },
      {
        name: "Street Wheels 54mm",
        price: 16500,
        image: seedPhoto("rayo/street-wheels-54mm", 1023),
      },
    ],
  },
];
