import type { NewStore, ShippingAddress } from "./schema/index.ts";

export interface SeedImage {
  url: string;
  width: number;
  height: number;
  alt: string;
  credit: string;
}

interface SeedProduct {
  isShowcase?: boolean;
  images: SeedImage[];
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

interface SeedBuyer {
  email: string;
  locale: string;
  address: ShippingAddress;
}

interface SeedStore extends Omit<NewStore, "id" | "ownerId"> {
  slug: string;
  products: SeedProduct[];
  shippingRates: { name: string; amount: number }[];
  buyers: SeedBuyer[];
  orderCount: number;
  trackingPrefix: string;
}

const unsplash = (photo: string) =>
  `https://images.unsplash.com/photo-${photo}?w=1600&q=80`;
const commons = (path: string) =>
  `https://upload.wikimedia.org/wikipedia/commons/${path}`;

const images = {
  deckOnWall: {
    url: unsplash("1547447134-cd3f5c716030"),
    width: 1600,
    height: 2000,
    credit: "Unsplash License",
  },
  threeDecks: {
    url: unsplash("1564982752979-3f7bc974d29a"),
    width: 1600,
    height: 2400,
    credit: "Unsplash License",
  },
  ledge: {
    url: unsplash("1520045892732-304bc3ac5d8e"),
    width: 1600,
    height: 1067,
    credit: "Unsplash License",
  },
  cruiser: {
    url: unsplash("1531565637446-32307b194362"),
    width: 1600,
    height: 1280,
    credit: "Unsplash License",
  },
  threeWheels: {
    url: commons(
      "thumb/0/04/Three_Skateboard_wheels.jpg/960px-Three_Skateboard_wheels.jpg",
    ),
    width: 960,
    height: 720,
    credit: "Wikimedia Commons, CC BY-SA 3.0",
  },
  wheelsFromBack: {
    url: commons(
      "thumb/3/3d/Skateboard_wheels_from_the_back.jpg/960px-Skateboard_wheels_from_the_back.jpg",
    ),
    width: 960,
    height: 960,
    credit: "Wikimedia Commons, CC BY-SA 3.0",
  },
  truck: {
    url: commons("9/98/Skateboard-truck.jpg"),
    width: 600,
    height: 420,
    credit: "Wikimedia Commons, CC BY 1.0",
  },
  boardOnSide: {
    url: commons(
      "thumb/2/25/Skateboard_on_side.JPG/960px-Skateboard_on_side.JPG",
    ),
    width: 960,
    height: 720,
    credit: "Wikimedia Commons, public domain",
  },
  gripTape: {
    url: commons(
      "thumb/7/7b/Grip_tape_Skateboard.jpg/960px-Grip_tape_Skateboard.jpg",
    ),
    width: 960,
    height: 720,
    credit: "Wikimedia Commons, CC0",
  },
  gripFromAbove: {
    url: commons(
      "thumb/7/73/Skateboard_upside.jpg/960px-Skateboard_upside.jpg",
    ),
    width: 960,
    height: 540,
    credit: "Wikimedia Commons, CC0",
  },
  deckUnderside: {
    url: commons(
      "thumb/c/c4/Skateboard_backside.jpg/960px-Skateboard_backside.jpg",
    ),
    width: 960,
    height: 540,
    credit: "Wikimedia Commons, CC0",
  },
  bearings: {
    url: commons("c/ce/Number-608_miniature_bearings.jpg"),
    width: 640,
    height: 480,
    credit: "Wikimedia Commons, CC BY-SA 3.0",
  },
};

function buyer(
  handle: string,
  locale: string,
  name: string,
  line1: string,
  city: string,
  state: string | undefined,
  postalCode: string,
  country: string,
): SeedBuyer {
  return {
    email: `${handle}@example.com`,
    locale,
    address: {
      name,
      line1,
      city,
      ...(state ? { state } : {}),
      postalCode,
      country: country.toUpperCase(),
    },
  };
}

export const demoStores: SeedStore[] = [
  {
    slug: "kickflip",
    name: "Kickflip Supply",
    description: "Decks, wheels and hardware for street skating.",
    defaultLocale: "en",
    locales: ["en", "es"],
    country: "us",
    currency: "usd",
    products: [
      {
        images: [
          {
            ...images.deckOnWall,
            alt: "Classic Deck leaning on a yellow wall",
          },
          { ...images.threeDecks, alt: "Three decks with fresh grip" },
        ],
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
        images: [
          {
            ...images.threeWheels,
            alt: "Three urethane wheels stacked on a bench",
          },
          {
            ...images.wheelsFromBack,
            alt: "Wheels and bearings seen from the back",
          },
        ],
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
        images: [
          { ...images.truck, alt: "Standard truck with forged baseplate" },
          {
            ...images.boardOnSide,
            alt: "Trucks mounted on a board resting on its side",
          },
        ],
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
        images: [
          { ...images.gripTape, alt: "Black grip tape on a deck" },
          { ...images.gripFromAbove, alt: "Grip tape seen from above" },
        ],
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
      {
        isShowcase: true,
        images: [{ ...images.cruiser, alt: "Red cruiser on a crosswalk" }],
        translations: [
          {
            locale: "en",
            name: 'Cruiser Complete 22"',
            description:
              "A plastic cruiser that is ready to roll out of the box.",
            slug: "cruiser-complete-22",
          },
          {
            locale: "es",
            name: 'Cruiser completo 22"',
            description: "Un cruiser de plástico listo para rodar.",
            slug: "cruiser-completo-22",
          },
        ],
        variants: [
          {
            name: "Red",
            options: { color: "Red" },
            sku: "KF-CRUISER-RED",
            price: 8999,
            inventory: 3,
          },
          {
            name: "Mint",
            options: { color: "Mint" },
            sku: "KF-CRUISER-MINT",
            price: 8999,
            inventory: 1,
          },
        ],
      },
      {
        isShowcase: true,
        images: [{ ...images.bearings, alt: "Steel bearings on a table" }],
        translations: [
          {
            locale: "en",
            name: "Precision Bearings",
            description: "Sealed steel bearings, set of eight with spacers.",
            slug: "precision-bearings",
          },
          {
            locale: "es",
            name: "Rodamientos de precisión",
            description: "Rodamientos de acero sellados, juego de ocho.",
            slug: "rodamientos-de-precision",
          },
        ],
        variants: [
          { name: "Set of 8", sku: "KF-BRG-8", price: 2499, inventory: 2 },
        ],
      },
    ],
    shippingRates: [
      { name: "Local pickup", amount: 0 },
      { name: "Standard (5–7 days)", amount: 599 },
      { name: "Express (1–2 days)", amount: 1899 },
    ],
    buyers: [
      buyer(
        "maya.chen",
        "en",
        "Maya Chen",
        "1428 Elm St",
        "Columbus",
        "OH",
        "43215",
        "us",
      ),
      buyer(
        "jordan.reyes",
        "en",
        "Jordan Reyes",
        "77 Harbor Ave",
        "Long Beach",
        "CA",
        "90802",
        "us",
      ),
      buyer(
        "sam.okafor",
        "en",
        "Sam Okafor",
        "310 W 4th St",
        "Austin",
        "TX",
        "78701",
        "us",
      ),
      buyer(
        "lucia.martinez",
        "es",
        "Lucía Martínez",
        "2200 SW 8th St",
        "Miami",
        "FL",
        "33135",
        "us",
      ),
      buyer(
        "dev.patel",
        "en",
        "Dev Patel",
        "915 Pine St",
        "Seattle",
        "WA",
        "98101",
        "us",
      ),
      buyer(
        "ana.gomez",
        "es",
        "Ana Gómez",
        "4512 N Broadway",
        "Chicago",
        "IL",
        "60640",
        "us",
      ),
      buyer(
        "tyler.brooks",
        "en",
        "Tyler Brooks",
        "18 Fulton St",
        "Brooklyn",
        "NY",
        "11201",
        "us",
      ),
      buyer(
        "kai.nakamura",
        "en",
        "Kai Nakamura",
        "640 Kapahulu Ave",
        "Honolulu",
        "HI",
        "96815",
        "us",
      ),
      buyer(
        "carlos.ruiz",
        "es",
        "Carlos Ruiz",
        "1150 Mission St",
        "San Francisco",
        "CA",
        "94103",
        "us",
      ),
      buyer(
        "riley.adams",
        "en",
        "Riley Adams",
        "52 Larimer St",
        "Denver",
        "CO",
        "80205",
        "us",
      ),
      buyer(
        "zoe.williams",
        "en",
        "Zoe Williams",
        "803 Peachtree St NE",
        "Atlanta",
        "GA",
        "30308",
        "us",
      ),
      buyer(
        "noah.kim",
        "en",
        "Noah Kim",
        "275 Burnside Ave",
        "Portland",
        "OR",
        "97214",
        "us",
      ),
    ],
    orderCount: 64,
    trackingPrefix: "1Z5R8W",
  },
  {
    slug: "rayo",
    name: "Rayo Skate",
    description: "متجر سكيت صغير في دبي.",
    defaultLocale: "ar",
    locales: ["ar", "en"],
    country: "ae",
    currency: "aed",
    products: [
      {
        images: [
          { ...images.deckUnderside, alt: "لوح البرق من الأسفل" },
          { ...images.ledge, alt: "متزلج على حافة بلوح البرق" },
        ],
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
        images: [{ ...images.bearings, alt: "محامل فولاذية على طاولة" }],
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
      {
        isShowcase: true,
        images: [
          { ...images.wheelsFromBack, alt: "عجلات ومحامل من الخلف" },
          { ...images.threeWheels, alt: "ثلاث عجلات على طاولة" },
        ],
        translations: [
          {
            locale: "ar",
            name: "عجلات الشارع 54 مم",
            description: "يوريثان صلب للحدائق والشوارع الناعمة.",
            slug: "عجلات-الشارع-54",
          },
          {
            locale: "en",
            name: "Street Wheels 54mm",
            description: "Hard urethane for parks and smooth streets.",
            slug: "street-wheels-54mm",
          },
        ],
        variants: [
          {
            name: "99A",
            options: { hardness: "99A" },
            sku: "RY-WHL-54-99",
            price: 16500,
            inventory: 2,
          },
          {
            name: "101A",
            options: { hardness: "101A" },
            sku: "RY-WHL-54-101",
            price: 16500,
            inventory: 11,
          },
        ],
      },
    ],
    shippingRates: [
      { name: "توصيل داخل دبي", amount: 1500 },
      { name: "شحن لكل الإمارات", amount: 3000 },
    ],
    buyers: [
      buyer(
        "omar.haddad",
        "ar",
        "عمر حداد",
        "شارع الوصل 21",
        "دبي",
        undefined,
        "",
        "ae",
      ),
      buyer(
        "layla.mansour",
        "ar",
        "ليلى منصور",
        "شارع الشيخ زايد 118",
        "دبي",
        undefined,
        "",
        "ae",
      ),
      buyer(
        "yousef.ali",
        "ar",
        "يوسف علي",
        "كورنيش أبوظبي 7",
        "أبوظبي",
        undefined,
        "",
        "ae",
      ),
      buyer(
        "hana.saleh",
        "en",
        "Hana Saleh",
        "Al Khan St 44",
        "Sharjah",
        undefined,
        "",
        "ae",
      ),
      buyer(
        "rami.aziz",
        "en",
        "Rami Aziz",
        "Jumeirah Beach Rd 302",
        "Dubai",
        undefined,
        "",
        "ae",
      ),
      buyer(
        "noor.khalil",
        "ar",
        "نور خليل",
        "شارع الاتحاد 9",
        "عجمان",
        undefined,
        "",
        "ae",
      ),
    ],
    orderCount: 26,
    trackingPrefix: "AE",
  },
];
