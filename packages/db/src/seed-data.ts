import type { SocialPlatform } from "./navigation.ts";
import type {
  NewStore,
  ShippingAddress,
  ShippingRateKind,
  StorePageKind,
} from "./schema/index.ts";

import { type SeedImage, seedImages, seedImageUrl } from "./seed-images.ts";

interface SeedProduct {
  isShowcase?: boolean;
  status?: "draft" | "archived";
  images: SeedImage[];
  translations: {
    locale: string;
    name: string;
    description: string;
    slug: string;
  }[];
  variants: {
    name: string;
    translations?: Record<string, string>;
    options?: Record<string, string>;
    sku: string;
    price: number;
    inventory: number;
  }[];
}

interface SeedCollection {
  translations: {
    locale: string;
    name: string;
    description: string;
    slug: string;
  }[];
  /** The products in the collection, in order, by their default-locale slug. */
  products: string[];
}

interface SeedPage {
  kind?: StorePageKind;
  translations: {
    locale: string;
    title: string;
    slug: string;
    body: string;
  }[];
}

interface SeedPost {
  /** Days from the seed time to publication: negative for past posts, positive for scheduled ones. */
  publishedInDays: number;
  coverImageUrl: string;
  authorName: string;
  tags: string[];
  translations: {
    locale: string;
    title: string;
    slug: string;
    excerpt: string;
    body: string;
    coverImageAlt: string;
  }[];
}

type SeedLinkTarget =
  | { kind: "path"; path: string }
  | { kind: "page"; slug: string }
  | { kind: "collection"; slug: string };

interface SeedNavLink {
  label?: string;
  labels?: Record<string, string>;
  target: SeedLinkTarget;
}

interface SeedNavigation {
  header: SeedNavLink[];
  footerColumns: {
    heading: string;
    headingLabels?: Record<string, string>;
    links: SeedNavLink[];
  }[];
  social: {
    platform: SocialPlatform;
    url: string;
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
  collections: SeedCollection[];
  pages?: SeedPage[];
  posts?: SeedPost[];
  navigation?: SeedNavigation;
  shippingRates: {
    name: string;
    amount: number;
    kind?: ShippingRateKind;
    translations?: Record<string, string>;
  }[];
  buyers: SeedBuyer[];
  orderCount: number;
  trackingPrefix: string;
}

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
    description:
      "Decks, wheels and hardware for street skating. Ships from Columbus, Ohio.",
    defaultLocale: "en",
    locales: ["en", "es"],
    country: "us",
    currency: "usd",
    accentColor: "#FFC800",
    hasGiftCards: true,
    giftCardAmounts: [2500, 5000, 10_000],
    coverHeadline: {
      en: "Decks pressed for street.",
      es: "Tablas prensadas para la calle.",
    },
    coverTagline: {
      en: "Decks, wheels and hardware for street skating. Ships from Columbus, Ohio.",
      es: "Tablas, ruedas y hardware para patinar en la calle. Envíos desde Columbus, Ohio.",
    },
    products: [
      {
        images: seedImages("kickflip/classic-deck", [
          "Classic Deck leaning on a yellow wall",
          "Classic Deck flipped against the sky",
          "A wall of decks in the shop",
          "Classic Deck on the ground with its shadow",
        ]),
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
        images: seedImages("kickflip/street-wheels-52mm", [
          "Four blue swirl street wheels",
          "Street wheels stacked in pairs",
          "Street wheels in a row",
        ]),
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
        images: seedImages("kickflip/standard-trucks", [
          "Pair of blue standard trucks",
          "Standard trucks from the side",
          "Standard trucks with red bushings",
          "Used standard trucks on concrete",
        ]),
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
        images: seedImages("kickflip/grip-tape", [
          "Printed grip tape going onto a deck",
          "Grip tape on top of a deck",
        ]),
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
          {
            name: "Standard",
            translations: { es: "Estándar" },
            sku: "KF-GRIP",
            price: 999,
            inventory: 50,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/cruiser-complete-22", [
          "Red cruiser on a crosswalk",
          "Mint cruiser on a court",
          "Red and blue cruisers on a railing",
          "Cruiser on a step",
        ]),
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
            translations: { es: "Rojo" },
            options: { color: "Red" },
            sku: "KF-CRUISER-RED",
            price: 8999,
            inventory: 3,
          },
          {
            name: "Mint",
            translations: { es: "Menta" },
            options: { color: "Mint" },
            sku: "KF-CRUISER-MINT",
            price: 8999,
            inventory: 1,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/precision-bearings", [
          "Eight red bearings in their case",
          "Bearings stacked on their case",
          "Bearings in a travel box",
        ]),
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
          {
            name: "Set of 8",
            translations: { es: "Juego de 8" },
            sku: "KF-BRG-8",
            price: 2499,
            inventory: 2,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/pro-deck", [
          "Pro Deck with stickers",
          "Pro Deck from below at the park",
          "Pro Deck flipped against the sky",
        ]),
        translations: [
          {
            locale: "en",
            name: "Pro Deck",
            description:
              "Seven-ply maple with a steeper kick for technical street.",
            slug: "pro-deck",
          },
          {
            locale: "es",
            name: "Tabla pro",
            description:
              "Arce de siete capas con colas más altas para técnica de calle.",
            slug: "tabla-pro",
          },
        ],
        variants: [
          {
            name: '8.38"',
            options: { width: "8.38" },
            sku: "KF-PRO-838",
            price: 6999,
            inventory: 14,
          },
          {
            name: '8.75"',
            options: { width: "8.75" },
            sku: "KF-PRO-875",
            price: 6999,
            inventory: 3,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/cruiser-wheels-60mm", [
          "Four red cruiser wheels",
          "Red cruiser wheels stacked",
          "Red cruiser wheels side by side",
          "Soft cruiser wheel up close",
        ]),
        translations: [
          {
            locale: "en",
            name: "Cruiser Wheels 60mm",
            description: "Soft 78A urethane that rolls over cracks.",
            slug: "cruiser-wheels-60mm",
          },
          {
            locale: "es",
            name: "Ruedas cruiser 60 mm",
            description: "Uretano blando 78A que pasa sobre las grietas.",
            slug: "ruedas-cruiser-60mm",
          },
        ],
        variants: [
          {
            name: "78A",
            options: { hardness: "78A" },
            sku: "KF-WHL-60-78",
            price: 3999,
            inventory: 22,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/hollow-trucks", [
          "Pair of purple hollow trucks",
          "Hollow trucks from the side",
          "Hollow trucks from the front",
        ]),
        translations: [
          {
            locale: "en",
            name: "Hollow Trucks",
            description:
              "Hollow kingpin and axle, about 40 grams lighter per pair.",
            slug: "hollow-trucks",
          },
          {
            locale: "es",
            name: "Ejes huecos",
            description: "Pivote y eje huecos, unos 40 gramos menos por par.",
            slug: "ejes-huecos",
          },
        ],
        variants: [
          {
            name: "139",
            options: { width: "139" },
            sku: "KF-TRK-H-139",
            price: 6499,
            inventory: 0,
          },
          {
            name: "149",
            options: { width: "149" },
            sku: "KF-TRK-H-149",
            price: 6499,
            inventory: 5,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/riser-pads", [
          "Truck baseplate bolted to a deck",
          "Truck mounted under a deck",
        ]),
        translations: [
          {
            locale: "en",
            name: "Riser Pads",
            description: "Soft 1/8 inch risers that stop wheel bite.",
            slug: "riser-pads",
          },
          {
            locale: "es",
            name: "Elevadores",
            description:
              "Elevadores blandos de 1/8 de pulgada contra el wheel bite.",
            slug: "elevadores",
          },
        ],
        variants: [
          {
            name: '1/8"',
            sku: "KF-RISER-18",
            price: 799,
            inventory: 40,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/hardware-set", [
          "Black hardware set",
          "Bolts and wheels laid out for assembly",
          "Hardware set bolts in a row",
        ]),
        translations: [
          {
            locale: "en",
            name: "Hardware Set",
            description: "Eight 1 inch bolts with nylon lock nuts.",
            slug: "hardware-set",
          },
          {
            locale: "es",
            name: "Juego de tornillos",
            description:
              "Ocho tornillos de 1 pulgada con tuercas de seguridad.",
            slug: "juego-de-tornillos",
          },
        ],
        variants: [
          {
            name: '1"',
            sku: "KF-HW-1",
            price: 499,
            inventory: 60,
          },
          {
            name: '1.25"',
            sku: "KF-HW-125",
            price: 549,
            inventory: 8,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/skate-tool", [
          "Skate tool tightening a wheel nut",
          "Skate tool on an axle",
          "Skater adjusting a board with a skate tool",
        ]),
        translations: [
          {
            locale: "en",
            name: "Skate Tool",
            description: "Three socket sizes, a hex key and a Phillips bit.",
            slug: "skate-tool",
          },
          {
            locale: "es",
            name: "Herramienta de skate",
            description:
              "Tres llaves de vaso, una llave Allen y una punta Phillips.",
            slug: "herramienta-de-skate",
          },
        ],
        variants: [
          {
            name: "Standard",
            sku: "KF-TOOL",
            price: 1499,
            inventory: 18,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("kickflip/clear-grip-tape", [
          "Clear grip tape over a bamboo deck up close",
          "Clear grip tape from the edge of the deck",
        ]),
        translations: [
          {
            locale: "en",
            name: "Clear Grip Tape",
            description: "See-through grip that shows off the graphic.",
            slug: "clear-grip-tape",
          },
          {
            locale: "es",
            name: "Lija transparente",
            description: "Lija transparente que deja ver el gráfico.",
            slug: "lija-transparente",
          },
        ],
        variants: [
          {
            name: "Standard",
            sku: "KF-GRIP-CLR",
            price: 1199,
            inventory: 0,
          },
        ],
      },
      {
        isShowcase: true,
        status: "draft",
        images: seedImages("kickflip/mini-deck-75", [
          "Mini deck with a bright graphic",
          "Black mini deck",
          "Mini deck on the street",
        ]),
        translations: [
          {
            locale: "en",
            name: 'Mini Deck 7.5"',
            description: "A narrower deck for younger skaters. Coming soon.",
            slug: "mini-deck-75",
          },
          {
            locale: "es",
            name: 'Tabla mini 7.5"',
            description:
              "Una tabla más estrecha para skaters jóvenes. Próximamente.",
            slug: "tabla-mini-75",
          },
        ],
        variants: [
          {
            name: '7.5"',
            options: { width: "7.5" },
            sku: "KF-MINI-75",
            price: 4999,
            inventory: 0,
          },
        ],
      },
      {
        isShowcase: true,
        status: "archived",
        images: seedImages("kickflip/classic-deck-first-edition", [
          "First edition deck on the ground",
          "First edition deck on a rail",
        ]),
        translations: [
          {
            locale: "en",
            name: "Classic Deck (First Edition)",
            description: "The original Classic Deck graphic, no longer made.",
            slug: "classic-deck-first-edition",
          },
          {
            locale: "es",
            name: "Tabla clásica (primera edición)",
            description:
              "El gráfico original de la tabla clásica, ya no se fabrica.",
            slug: "tabla-clasica-primera-edicion",
          },
        ],
        variants: [
          {
            name: '8.0"',
            options: { width: "8.0" },
            sku: "KF-DECK-V1-80",
            price: 5999,
            inventory: 0,
          },
        ],
      },
    ],
    collections: [
      {
        translations: [
          {
            locale: "en",
            name: "Decks",
            description: "Popsicle decks for street and park, plus completes.",
            slug: "decks",
          },
          {
            locale: "es",
            name: "Tablas",
            description: "Tablas popsicle para calle y parque, y completos.",
            slug: "tablas",
          },
        ],
        products: [
          "classic-deck",
          "pro-deck",
          "mini-deck-75",
          "cruiser-complete-22",
        ],
      },
      {
        translations: [
          {
            locale: "en",
            name: "Wheels",
            description: "Hard street wheels and soft cruiser wheels.",
            slug: "wheels",
          },
          {
            locale: "es",
            name: "Ruedas",
            description: "Ruedas duras de calle y ruedas blandas de cruiser.",
            slug: "ruedas",
          },
        ],
        products: ["street-wheels-52mm", "cruiser-wheels-60mm"],
      },
      {
        translations: [
          {
            locale: "en",
            name: "Trucks",
            description: "Standard and hollow trucks in every width we stock.",
            slug: "trucks",
          },
          {
            locale: "es",
            name: "Ejes",
            description: "Ejes estándar y huecos en todos los anchos.",
            slug: "ejes",
          },
        ],
        products: ["standard-trucks", "hollow-trucks"],
      },
      {
        translations: [
          {
            locale: "en",
            name: "Hardware",
            description:
              "Bearings, bolts, grip tape and the tools to fit them.",
            slug: "hardware",
          },
          {
            locale: "es",
            name: "Herrajes",
            description:
              "Rodamientos, tornillos, lija y las herramientas para montarlos.",
            slug: "herrajes",
          },
        ],
        products: [
          "precision-bearings",
          "hardware-set",
          "riser-pads",
          "skate-tool",
          "grip-tape",
          "clear-grip-tape",
        ],
      },
    ],
    shippingRates: [
      {
        name: "Local pickup",
        amount: 0,
        kind: "pickup",
        translations: { es: "Recogida en tienda" },
      },
      {
        name: "Standard (5–7 days)",
        amount: 599,
        translations: { es: "Estándar (5–7 días)" },
      },
      {
        name: "Express (1–2 days)",
        amount: 1899,
        translations: { es: "Exprés (1–2 días)" },
      },
    ],
    posts: [
      {
        publishedInDays: -24,
        coverImageUrl: seedImageUrl("kickflip/classic-deck", 0),
        authorName: "Maya Ortiz",
        tags: ["team", "news"],
        translations: [
          {
            locale: "en",
            title: "Meet the Kickflip team",
            slug: "meet-the-team",
            excerpt:
              "Three skaters, one shop in Columbus. Here's who sets up your board and what we ride ourselves.",
            body: "<p>Kickflip Supply started as a grip-tape table at the Saturday market. Today three of us run the shop, and every one of us still skates before opening.</p><h2>Who's behind the counter</h2><ul><li><strong>Maya</strong> sets up completes and knows every bushing we stock.</li><li><strong>Dre</strong> runs the online orders and packs every box.</li><li><strong>Sam</strong> picks the decks and tests them on the courthouse ledges.</li></ul><p>Come say hi. We're happy to talk shapes, even if you're not buying.</p>",
            coverImageAlt:
              "A deck with colorful graphics leaning against a yellow wall",
          },
          {
            locale: "es",
            title: "Conoce al equipo de Kickflip",
            slug: "conoce-al-equipo",
            excerpt:
              "Tres skaters, una tienda en Columbus. Te contamos quién arma tu tabla y qué patinamos nosotros.",
            body: "<p>Kickflip Supply empezó como una mesa de lijas en el mercado de los sábados. Hoy somos tres en la tienda, y todos seguimos patinando antes de abrir.</p><h2>Quién está detrás del mostrador</h2><ul><li><strong>Maya</strong> arma los completos y conoce cada goma que vendemos.</li><li><strong>Dre</strong> lleva los pedidos en línea y prepara cada caja.</li><li><strong>Sam</strong> elige las tablas y las prueba en los bordillos del juzgado.</li></ul><p>Pasa a saludar. Hablamos de formas aunque no vengas a comprar.</p>",
            coverImageAlt:
              "Una tabla con gráficos de colores apoyada en una pared amarilla",
          },
        ],
      },
      {
        publishedInDays: -12,
        coverImageUrl: seedImageUrl("kickflip/cruiser-complete-22", 0),
        authorName: "Dre Williams",
        tags: ["drops"],
        translations: [
          {
            locale: "en",
            title: "The 22-inch cruiser is back",
            slug: "cruiser-restock",
            excerpt:
              "Our smallest complete sold out in a week last spring. The restock is in, with softer wheels this time.",
            body: "<p>The 22-inch cruiser complete is back on the wall. It fits in a backpack and rolls over cracked sidewalks without a fuss.</p><h2>What changed</h2><p>We swapped the stock wheels for 78a ones, so it's quieter and grips better on rough pavement. The trucks and bearings stay the same.</p><blockquote><p>Light enough to carry to class, loose enough to carve the parking garage.</p></blockquote><p>Stock is limited to one batch, so grab one while they last.</p>",
            coverImageAlt: "A red cruiser board on a striped crosswalk",
          },
          {
            locale: "es",
            title: "Vuelve el cruiser de 22 pulgadas",
            slug: "vuelve-el-cruiser",
            excerpt:
              "Nuestro completo más pequeño se agotó en una semana la primavera pasada. Ya llegó la reposición, ahora con ruedas más blandas.",
            body: "<p>El cruiser completo de 22 pulgadas vuelve a la pared. Cabe en una mochila y rueda por aceras agrietadas sin problemas.</p><h2>Qué cambió</h2><p>Cambiamos las ruedas de serie por unas de 78a, así que es más silencioso y agarra mejor en asfalto rugoso. Los ejes y rodamientos siguen igual.</p><blockquote><p>Ligero para llevarlo a clase, suelto para tallar el estacionamiento.</p></blockquote><p>Solo hay un lote, así que hazte con uno mientras duren.</p>",
            coverImageAlt: "Un cruiser rojo sobre un paso de peatones",
          },
        ],
      },
      {
        publishedInDays: -3,
        coverImageUrl: seedImageUrl("kickflip/precision-bearings", 0),
        authorName: "Sam Lee",
        tags: ["news"],
        translations: [
          {
            locale: "en",
            title: "How to clean your bearings",
            slug: "clean-your-bearings",
            excerpt:
              "Gritty bearings slow you down. Ten minutes and a few tools bring them back.",
            body: "<p>If your board sounds like a coffee grinder, your bearings need a clean. Here's how we do it at the shop.</p><ol><li>Pop the bearings out with a skate tool.</li><li>Lift the shields with a pin and soak the bearings in citrus cleaner.</li><li>Dry them completely, then add two drops of speed oil each.</li><li>Press the shields back on and reinstall.</li></ol><p>Don't have the tools? Bring your board in and we'll do it while you wait.</p>",
            coverImageAlt: "Eight red bearings in a clear case",
          },
          {
            locale: "es",
            title: "Cómo limpiar tus rodamientos",
            slug: "limpiar-rodamientos",
            excerpt:
              "Los rodamientos con arena te frenan. Diez minutos y unas pocas herramientas los dejan como nuevos.",
            body: "<p>Si tu tabla suena como un molinillo de café, tus rodamientos necesitan limpieza. Así lo hacemos en la tienda.</p><ol><li>Saca los rodamientos con una llave de skate.</li><li>Levanta las tapas con un alfiler y remójalos en limpiador cítrico.</li><li>Sécalos por completo y añade dos gotas de aceite a cada uno.</li><li>Vuelve a poner las tapas y móntalos.</li></ol><p>¿No tienes herramientas? Trae tu tabla y lo hacemos mientras esperas.</p>",
            coverImageAlt: "Ocho rodamientos rojos en un estuche transparente",
          },
        ],
      },
      {
        publishedInDays: 7,
        coverImageUrl: seedImageUrl("kickflip/pro-deck", 0),
        authorName: "Maya Ortiz",
        tags: ["drops", "team"],
        translations: [
          {
            locale: "en",
            title: "Pro deck: the team shape",
            slug: "team-shape",
            excerpt:
              "We worked with a local press on a shape of our own. It lands on the wall next week.",
            body: "<p>After a year of sketches and test boards, the Kickflip team shape is done: a medium concave with a slightly longer nose for ledge tricks.</p><p>It drops in 8.25 and 8.5, pressed from the same seven-ply maple as our classic deck.</p>",
            coverImageAlt:
              "A deck with hand-drawn sailor graphics and orange wheels",
          },
          {
            locale: "es",
            title: "Tabla pro: la forma del equipo",
            slug: "forma-del-equipo",
            excerpt:
              "Trabajamos con una prensa local en una forma propia. Llega a la pared la próxima semana.",
            body: "<p>Tras un año de bocetos y tablas de prueba, la forma del equipo Kickflip está lista: concavidad media y un nose algo más largo para trucos en bordillos.</p><p>Sale en 8.25 y 8.5, prensada con el mismo arce de siete capas que nuestra tabla clásica.</p>",
            coverImageAlt: "Una tabla con dibujos marineros y ruedas naranjas",
          },
        ],
      },
    ],
    pages: [
      {
        translations: [
          {
            locale: "en",
            title: "About",
            slug: "about",
            body: "<p>Kickflip Supply is an independent skate shop in Columbus, Ohio. Every deck we stock is pressed from seven-ply North American maple and tested on local ledges.</p><h2>Visit the shop</h2><p>Stop by for grip jobs, bearing swaps and local pickup Monday through Saturday.</p>",
          },
          {
            locale: "es",
            title: "Nosotros",
            slug: "nosotros",
            body: "<p>Kickflip Supply es una tienda independiente de skate en Columbus, Ohio. Cada tabla está prensada en arce norteamericano de siete capas.</p><h2>Visita la tienda</h2><p>Pasa de lunes a sábado para colocar lija, cambiar rodamientos o recoger tu pedido.</p>",
          },
        ],
      },
      {
        kind: "shipping",
        translations: [
          {
            locale: "en",
            title: "Shipping",
            slug: "shipping",
            body: "<p>Orders ship from Columbus, Ohio within two working days.</p><h2>Rates</h2><table><tbody><tr><td>United States</td><td>$8, free over $75</td></tr><tr><td>Canada</td><td>$18</td></tr><tr><td>Everywhere else</td><td>$32</td></tr></tbody></table><p>You’ll get a tracking link by email when your order leaves.</p>",
          },
          {
            locale: "es",
            title: "Envíos",
            slug: "envios",
            body: "<p>Los pedidos salen desde Columbus, Ohio en un plazo de dos días hábiles.</p><h2>Tarifas</h2><table><tbody><tr><td>Estados Unidos</td><td>$8, gratis desde $75</td></tr><tr><td>Canadá</td><td>$18</td></tr><tr><td>Resto del mundo</td><td>$32</td></tr></tbody></table><p>Recibirás un enlace de seguimiento por correo cuando salga tu pedido.</p>",
          },
        ],
      },
      {
        kind: "refund",
        translations: [
          {
            locale: "en",
            title: "Returns",
            slug: "returns",
            body: "<p>Unused decks, wheels and hardware can be returned within 30 days of delivery for a full refund.</p><h2>How to start a return</h2><p>Reply to your order confirmation email with your order number and we’ll send a prepaid label.</p>",
          },
          {
            locale: "es",
            title: "Devoluciones",
            slug: "devoluciones",
            body: "<p>Puedes devolver tablas, ruedas y herrajes sin usar en un plazo de 30 días desde la entrega.</p><h2>Cómo iniciar una devolución</h2><p>Responde a tu correo de confirmación con el número de pedido y te enviaremos una etiqueta.</p>",
          },
        ],
      },
      {
        kind: "terms",
        translations: [
          {
            locale: "en",
            title: "Terms of service",
            slug: "terms",
            body: "<p>These terms cover orders placed with Kickflip Supply. By placing an order, you agree to them.</p><h2>Orders and prices</h2><p>Prices are shown in US dollars and include any discounts at checkout. We may cancel an order if an item turns out to be out of stock, and we refund it in full when we do.</p><h2>Returns</h2><p>Unused items can be returned within 30 days of delivery, as described on our Returns page.</p>",
          },
          {
            locale: "es",
            title: "Términos del servicio",
            slug: "terminos",
            body: "<p>Estos términos cubren los pedidos hechos en Kickflip Supply. Al hacer un pedido, los aceptas.</p><h2>Pedidos y precios</h2><p>Los precios se muestran en dólares estadounidenses e incluyen los descuentos aplicados al pagar. Podemos cancelar un pedido si un artículo se agota, y en ese caso lo reembolsamos por completo.</p><h2>Devoluciones</h2><p>Puedes devolver artículos sin usar en un plazo de 30 días desde la entrega, como se explica en la página de Devoluciones.</p>",
          },
        ],
      },
      {
        kind: "privacy",
        translations: [
          {
            locale: "en",
            title: "Privacy policy",
            slug: "privacy",
            body: "<p>We collect your name, email and shipping address to fulfil your order and send you updates about it.</p><h2>Payments</h2><p>Payments are handled by Stripe. We never see or store your card details.</p><h2>Your data</h2><p>We don’t sell your data. Reply to any order email to ask for a copy of what we hold or to have it deleted.</p>",
          },
          {
            locale: "es",
            title: "Política de privacidad",
            slug: "privacidad",
            body: "<p>Recogemos tu nombre, correo y dirección de envío para preparar tu pedido y avisarte de su estado.</p><h2>Pagos</h2><p>Stripe procesa los pagos. Nunca vemos ni guardamos los datos de tu tarjeta.</p><h2>Tus datos</h2><p>No vendemos tus datos. Responde a cualquier correo de tu pedido para pedir una copia de lo que guardamos o para que lo borremos.</p>",
          },
        ],
      },
    ],
    navigation: {
      header: [
        {
          label: "Shop all",
          labels: { es: "Ver todo" },
          target: { kind: "path", path: "/" },
        },
        { target: { kind: "page", slug: "about" } },
        { target: { kind: "page", slug: "shipping" } },
      ],
      footerColumns: [
        {
          heading: "Shop",
          headingLabels: { es: "Comprar" },
          links: [
            {
              label: "All products",
              labels: { es: "Todos los productos" },
              target: { kind: "path", path: "/" },
            },
            { target: { kind: "collection", slug: "decks" } },
            { target: { kind: "collection", slug: "wheels" } },
          ],
        },
        {
          heading: "Help",
          headingLabels: { es: "Ayuda" },
          links: [
            { target: { kind: "page", slug: "shipping" } },
            { target: { kind: "page", slug: "returns" } },
          ],
        },
        {
          heading: "Store",
          headingLabels: { es: "Tienda" },
          links: [{ target: { kind: "page", slug: "about" } }],
        },
      ],
      social: [
        { platform: "instagram", url: "https://instagram.com/kickflipsupply" },
        { platform: "youtube", url: "https://youtube.com/@kickflipsupply" },
      ],
    },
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
    orderCount: 96,
    trackingPrefix: "1Z5R8W",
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
        images: seedImages("rayo/lightning-deck", [
          "رف مليء بألواح التزلج",
          "ألواح خشبية معلقة على الحائط",
          "ألواح ملونة معلقة على الحائط",
        ]),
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
        images: seedImages("rayo/fast-bearings", [
          "محامل خضراء مصفوفة",
          "محامل مكدسة",
          "محامل في علبتها",
        ]),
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
        images: seedImages("rayo/street-wheels-54mm", [
          "أربع عجلات حمراء في غلافها",
          "عجلات حمراء في غلافها",
          "عجلة شارع عن قرب",
        ]),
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
      {
        isShowcase: true,
        images: seedImages("rayo/cruiser-complete-27", [
          "لوح كروزر أسود على الأرض",
          "لوح كروزر أزرق على الحائط",
          "لوح كروزر رمادي من الجانب",
        ]),
        translations: [
          {
            locale: "ar",
            name: "لوح كروزر 27 إنش",
            description: "لوح كامل بعجلات طرية للتنقل في المدينة.",
            slug: "لوح-كروزر-27",
          },
          {
            locale: "en",
            name: 'Cruiser Complete 27"',
            description:
              "A complete board with soft wheels for getting around the city.",
            slug: "cruiser-complete-27",
          },
        ],
        variants: [
          {
            name: "Sand",
            options: { color: "Sand" },
            sku: "RY-CRU-27-SND",
            price: 34900,
            inventory: 6,
          },
          {
            name: "Blue",
            options: { color: "Blue" },
            sku: "RY-CRU-27-BLU",
            price: 34900,
            inventory: 1,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("rayo/grip-tape", [
          "شريط جريب أسود على لوح",
          "شريط جريب من الأعلى",
        ]),
        translations: [
          {
            locale: "ar",
            name: "شريط الجريب",
            description: "شريط أسود خشن يثبت قدميك على اللوح.",
            slug: "شريط-الجريب",
          },
          {
            locale: "en",
            name: "Grip Tape",
            description: "Coarse black grip that keeps your feet on the board.",
            slug: "grip-tape",
          },
        ],
        variants: [
          {
            name: "Standard",
            sku: "RY-GRIP",
            price: 4500,
            inventory: 30,
          },
        ],
      },
      {
        isShowcase: true,
        images: seedImages("rayo/standard-trucks", [
          "محوران أحمران بقاعدة زرقاء",
          "محاور قياسية من الجانب",
          "محاور قياسية بقاعدة زرقاء",
        ]),
        translations: [
          {
            locale: "ar",
            name: "محاور قياسية",
            description: "محاور ألمنيوم بقاعدة مطروقة.",
            slug: "محاور-قياسية",
          },
          {
            locale: "en",
            name: "Standard Trucks",
            description: "Aluminium trucks with a forged baseplate.",
            slug: "standard-trucks",
          },
        ],
        variants: [
          {
            name: "149",
            options: { width: "149" },
            sku: "RY-TRK-149",
            price: 18900,
            inventory: 2,
          },
        ],
      },
      {
        isShowcase: true,
        status: "draft",
        images: seedImages("rayo/desert-deck", [
          "لوحان بلون الرمال",
          "لوح الصحراء في الضوء",
        ]),
        translations: [
          {
            locale: "ar",
            name: "لوح الصحراء",
            description: "إصدار محدود بألوان الرمال، قريبًا.",
            slug: "لوح-الصحراء",
          },
          {
            locale: "en",
            name: "Desert Deck",
            description: "A limited sand-coloured edition, coming soon.",
            slug: "desert-deck",
          },
        ],
        variants: [
          {
            name: '8.25"',
            options: { width: "8.25" },
            sku: "RY-DSRT-825",
            price: 24900,
            inventory: 0,
          },
        ],
      },
    ],
    collections: [
      {
        translations: [
          {
            locale: "ar",
            name: "ألواح",
            description: "ألواح للشارع والكروزر.",
            slug: "decks",
          },
          {
            locale: "en",
            name: "Decks",
            description: "Decks for the street and for cruising.",
            slug: "decks",
          },
        ],
        products: ["لوح-البرق", "لوح-كروزر-27", "لوح-الصحراء"],
      },
      {
        translations: [
          {
            locale: "ar",
            name: "عجلات",
            description: "عجلات صلبة للشارع.",
            slug: "wheels",
          },
          {
            locale: "en",
            name: "Wheels",
            description: "Hard wheels for the street.",
            slug: "wheels",
          },
        ],
        products: ["عجلات-الشارع-54"],
      },
      {
        translations: [
          {
            locale: "ar",
            name: "محاور",
            description: "محاور قياسية لكل عرض.",
            slug: "trucks",
          },
          {
            locale: "en",
            name: "Trucks",
            description: "Standard trucks for every width.",
            slug: "trucks",
          },
        ],
        products: ["محاور-قياسية"],
      },
      {
        translations: [
          {
            locale: "ar",
            name: "قطع التركيب",
            description: "محامل وشريط جريب وكل ما يلزم للتركيب.",
            slug: "hardware",
          },
          {
            locale: "en",
            name: "Hardware",
            description:
              "Bearings, grip tape and everything to set up a board.",
            slug: "hardware",
          },
        ],
        products: ["محامل-سريعة", "شريط-الجريب"],
      },
    ],
    shippingRates: [
      {
        name: "توصيل داخل دبي",
        amount: 1500,
        translations: { en: "Delivery within Dubai" },
      },
      {
        name: "شحن لكل الإمارات",
        amount: 3000,
        translations: { en: "Shipping across the UAE" },
      },
    ],
    pages: [
      {
        translations: [
          {
            locale: "ar",
            title: "الشحن",
            slug: "shipping",
            body: "<p>نجهّز الطلبات ونشحنها من دبي خلال يومي عمل.</p><h2>الأسعار</h2><table><tbody><tr><td>داخل دبي</td><td>15 د.إ</td></tr><tr><td>باقي الإمارات</td><td>30 د.إ</td></tr></tbody></table><p>ستصلك رسالة برقم التتبّع فور خروج الطلب.</p>",
          },
          {
            locale: "en",
            title: "Shipping",
            slug: "shipping-en",
            body: "<p>Orders ship from Dubai within two working days.</p><h2>Rates</h2><table><tbody><tr><td>Dubai</td><td>AED 15</td></tr><tr><td>Rest of UAE</td><td>AED 30</td></tr></tbody></table><p>You’ll get a tracking link by email when your order leaves.</p>",
          },
        ],
      },
      {
        translations: [
          {
            locale: "ar",
            title: "عن المتجر",
            slug: "about",
            body: "<p>رايو متجر تزلّج مستقل في دبي للألواح والعجلات وقطع التزلّج المختارة بعناية.</p>",
          },
          {
            locale: "en",
            title: "About",
            slug: "about-en",
            body: "<p>Rayo Skate is an independent skate shop in Dubai stocking decks, wheels and hardware.</p>",
          },
        ],
      },
    ],
    navigation: {
      header: [
        {
          label: "كل المنتجات",
          labels: { en: "Shop all" },
          target: { kind: "path", path: "/" },
        },
        { target: { kind: "page", slug: "about" } },
        { target: { kind: "page", slug: "shipping" } },
      ],
      footerColumns: [
        {
          heading: "المتجر",
          headingLabels: { en: "Store" },
          links: [
            {
              label: "كل المنتجات",
              labels: { en: "All products" },
              target: { kind: "path", path: "/" },
            },
            { target: { kind: "page", slug: "about" } },
          ],
        },
        {
          heading: "المساعدة",
          headingLabels: { en: "Help" },
          links: [{ target: { kind: "page", slug: "shipping" } }],
        },
      ],
      social: [
        { platform: "instagram", url: "https://instagram.com/rayoskate" },
      ],
    },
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
    orderCount: 40,
    trackingPrefix: "AE",
  },
];
