const unsplash = (photo: string) =>
  `https://images.unsplash.com/photo-${photo}?w=1600&q=80`;
const commons = (path: string) =>
  `https://upload.wikimedia.org/wikipedia/commons/${path}`;

export const demoImages = {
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

/** The URLs of every demo image, for the app's image allowlist. */
export const demoImageUrls = Object.values(demoImages).map(
  (image) => image.url,
);
