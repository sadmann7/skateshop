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
