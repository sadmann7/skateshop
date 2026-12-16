import { demoStoreSlug } from "@/lib/site";

export const demoCurrency = "usd";

export interface DemoProduct {
  slug: string;
  name: string;
  variantId: string;
  variantName: string;
  price: number;
  stock: number;
  image: string;
}

const cruiserWheels: DemoProduct = {
  slug: "cruiser-wheels-60mm",
  name: "Cruiser Wheels 60mm",
  variantId: "cruiser-wheels-60mm-78a",
  variantName: "78A",
  price: 3999,
  stock: 14,
  image: "/images/seed/kickflip/cruiser-wheels-60mm-1.webp",
};

const bearings: DemoProduct = {
  slug: "precision-bearings",
  name: "Precision Bearings",
  variantId: "precision-bearings-8",
  variantName: "Set of 8",
  price: 2499,
  stock: 22,
  image: "/images/seed/kickflip/precision-bearings-1.webp",
};

const gripTape: DemoProduct = {
  slug: "grip-tape",
  name: "Grip Tape",
  variantId: "grip-tape-standard",
  variantName: "Standard",
  price: 999,
  stock: 3,
  image: "/images/seed/kickflip/grip-tape-1.webp",
};

export const demoProducts = [cruiserWheels, bearings, gripTape];

export function getDemoProductHref(slug: string) {
  return `/s/${demoStoreSlug}/${slug}`;
}

export const demoOrderNow = new Date("2026-12-15T17:40:00Z");

export const demoOrder = {
  number: "#4F2A91C0",
  lines: [
    { product: cruiserWheels, quantity: 1 },
    { product: bearings, quantity: 2 },
  ],
  shipping: 599,
  placedAt: new Date("2026-12-15T14:02:00Z"),
  paidAt: new Date("2026-12-15T14:03:00Z"),
  emailedAt: new Date("2026-12-15T14:03:30Z"),
};

function seeded(index: number) {
  const x = Math.sin(index * 12.9898) * 43_758.5453;
  return x - Math.floor(x);
}

const dayMs = 24 * 60 * 60 * 1000;
const lastDay = Date.UTC(2026, 11, 15);

function dayKey(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

export const demoSalesSeries = Array.from({ length: 30 }, (_, index) => {
  const time = lastDay - (29 - index) * dayMs;
  const weekend = [0, 6].includes(new Date(time).getUTCDay()) ? 1.45 : 1;
  const growth = 1 + index / 60;
  const orders = Math.round((2 + seeded(index) * 3) * weekend * growth);
  const previousOrders = Math.round((2 + seeded(index + 40) * 3) * weekend);
  return {
    key: dayKey(time),
    previousKey: dayKey(time - 30 * dayMs),
    orders,
    previousOrders,
    sales: orders * (3600 + Math.round(seeded(index + 80) * 1800)),
    previousSales:
      previousOrders * (3400 + Math.round(seeded(index + 120) * 1600)),
  };
});
