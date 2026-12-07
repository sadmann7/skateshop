const licenses = {
  "Unsplash License": "https://unsplash.com/license",
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
};

type License = keyof typeof licenses;

export interface SeedPhoto {
  size: number;
  author: string;
  license: License;
  source: string;
}

export interface SeedImage {
  url: string;
  width: number;
  height: number;
  alt: string;
  credit: string;
}

export const seedImageDirectory = "/images/seed";

function unsplash(id: string, author: string, size = 1200): SeedPhoto {
  return {
    size,
    author,
    license: "Unsplash License",
    source: `https://images.unsplash.com/photo-${id}`,
  };
}

function flickr(id: string, size = 1024): SeedPhoto {
  return {
    size,
    author: "Martin Talavášek",
    license: "CC BY 2.0",
    source: `https://www.flickr.com/photos/116118903@N04/${id}`,
  };
}

function commons(
  file: string,
  author: string,
  license: License,
  size = 1200,
): SeedPhoto {
  return {
    size,
    author,
    license,
    source: `https://commons.wikimedia.org/wiki/File:${file}`,
  };
}

export const seedPhotos: Record<string, SeedPhoto[]> = {
  "kickflip/classic-deck": [
    unsplash("1547447134-cd3f5c716030", "Niket Nigde"),
    unsplash("1704871132536-227e0e024348", "Hector Reyes"),
    unsplash("1703206509692-3fd10c50cc2f", "Jonathan Chaves"),
    unsplash("1622318543997-b79fa073ef97", "krzhck"),
  ],
  "kickflip/street-wheels-52mm": [
    flickr("15024219744"),
    flickr("15458983477", 1023),
    flickr("15642278421"),
    unsplash("1761772782870-e59783ba47f7", "Pict4life"),
  ],
  "kickflip/standard-trucks": [
    flickr("15621254236"),
    flickr("15458834128", 1023),
    flickr("15645797922"),
    unsplash("1646215321483-f81e5280f7a4", "Drakery 3D"),
  ],
  "kickflip/grip-tape": [
    unsplash("1495361276969-f11591d57520", "The Nigmatic"),
    unsplash("1764567386744-090d5ff67d66", "Ed Parker"),
  ],
  "kickflip/cruiser-complete-22": [
    unsplash("1531565637446-32307b194362", "Max Tarkhov"),
    unsplash("1610028739310-305d77643563", "Priyanuch Konkaew"),
    unsplash("1635157699551-5317e01e200c", "Aldara Gutiérrez Pol"),
    unsplash("1778178877216-a4c15bd31a2f", "Dmytro Bayer"),
  ],
  "kickflip/precision-bearings": [
    flickr("15642281841"),
    flickr("15458840128"),
    flickr("15458839908"),
  ],
  "kickflip/pro-deck": [
    unsplash("1650214700263-fcd98551b837", "ksama"),
    unsplash("1568072101824-9ec975d5856a", "The Nigmatic"),
    unsplash("1616667870981-b0550584498a", "Pia Kamp"),
    unsplash("1536318431364-5cc762cfc8ec", "Lukas Bato"),
  ],
  "kickflip/cruiser-wheels-60mm": [
    flickr("15642278351"),
    flickr("15024219444"),
    flickr("15459392660", 1023),
    unsplash("1558355503-9634619bf559", "Jan Kopřiva"),
  ],
  "kickflip/hollow-trucks": [
    flickr("15645797712", 1023),
    flickr("15024814373", 1023),
    unsplash("1763369520292-b05a075a2f9e", "Igor Shalyminov"),
  ],
  "kickflip/riser-pads": [
    unsplash("1753429703464-14395d44188a", "Kiko Camaclang"),
    unsplash("1700929978522-6dc4afab3c36", "Omar Roque"),
  ],
  "kickflip/hardware-set": [
    flickr("15645801062"),
    unsplash("1645457994150-4885059f34ef", "Farkas Mario"),
    flickr("15024221574", 1023),
  ],
  "kickflip/skate-tool": [
    unsplash("1764537792204-97a65df45fc2", "Ed Parker"),
    unsplash("1565991144913-add2713ae8a2", "Anton Danilov"),
    unsplash("1542729368-abee233a3a3a", "Oleg Ivanov"),
  ],
  "kickflip/clear-grip-tape": [
    commons(
      "Globe_Front_Clear_Grip_Tape_Bamboo_TOP.JPG",
      "Yannik Ullersperger",
      "CC BY-SA 4.0",
    ),
    commons(
      "Globe_Front_Clear_Grip_Tape_Bamboo_SIDE.JPG",
      "Yannik Ullersperger",
      "CC BY-SA 4.0",
    ),
  ],
  "kickflip/mini-deck-75": [
    unsplash("1528113989741-393d8c165c53", "Nik"),
    flickr("16494336492"),
    unsplash("1624295453302-735f835a768c", "Bradley Lembach"),
  ],
  "kickflip/classic-deck-first-edition": [
    unsplash("1422000670866-529d53611fe9", "Andrew Guan"),
    unsplash("1632949946065-ff32b33b3c1a", "Jan Kopřiva"),
  ],
  "rayo/lightning-deck": [
    unsplash("1567606940890-717aec672c0f", "Oleg Gospodarec"),
    unsplash("1607822775841-940a09c90117", "Linpaul Rodney"),
    unsplash("1738666829947-50830005d40e", "Declan Sun"),
  ],
  "rayo/fast-bearings": [
    flickr("15458321299"),
    flickr("15024222414"),
    flickr("15459396120", 1023),
  ],
  "rayo/street-wheels-54mm": [
    flickr("15024216904", 1023),
    flickr("15645798612", 1023),
    unsplash("1753429704089-94010a251e36", "Kiko Camaclang"),
  ],
  "rayo/cruiser-complete-27": [
    unsplash("1466074395296-41cba23ce4f8", "Imani Bahati"),
    unsplash("1593925627619-0dfa98c2fb17", "Haidan"),
    unsplash("1586718103582-a89a7f441600", "Dan Farrell"),
  ],
  "rayo/grip-tape": [
    commons("Skateboard_upside.jpg", "Cynroya", "CC0"),
    commons("Grip_tape_Skateboard.jpg", "AugLarkin", "CC0"),
  ],
  "rayo/standard-trucks": [
    flickr("15459389270", 1023),
    flickr("15621253826"),
    flickr("15644978465"),
  ],
  "rayo/desert-deck": [
    unsplash("1576927863446-a2fa45d1e929", "Alexis Fauvet"),
    unsplash("1604272986296-7148bbfb89a7", "Jan Kopřiva"),
  ],
};

export function seedImageUrl(key: string, position: number) {
  return `${seedImageDirectory}/${key}-${position + 1}.webp`;
}

export function seedImages(key: string, alts: string[]): SeedImage[] {
  const photos = seedPhotos[key];
  if (!photos || photos.length !== alts.length) {
    throw new Error(
      `${key} has ${photos?.length ?? 0} seed photos but ${alts.length} alt texts.`,
    );
  }
  return photos.map((photo, position) => ({
    url: seedImageUrl(key, position),
    width: photo.size,
    height: photo.size,
    alt: alts[position] ?? "",
    credit: `${photo.author}, ${photo.license}, ${photo.source}`,
  }));
}

export function seedCreditsMarkdown() {
  const rows = Object.entries(seedPhotos).flatMap(([key, photos]) =>
    photos.map(
      (photo, position) =>
        `| ${seedImageUrl(key, position).slice(seedImageDirectory.length + 1)} | ${photo.author} | [${photo.license}](${licenses[photo.license]}) | ${photo.source} |`,
    ),
  );
  return [
    "# Seed image credits",
    "",
    "The demo seed uses these photos. Each one is cropped or padded to a square, resized and saved as WebP. Each photo is covered by its own license below, not by the repository license, and an edited CC BY-SA photo stays under CC BY-SA.",
    "",
    "Run `pnpm -F @skateshop/db seed:credits` after changing `seed-images.ts`.",
    "",
    "| File | Author | License | Source |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}
