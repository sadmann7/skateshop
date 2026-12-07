import { writeFileSync } from "node:fs";

import { seedCreditsMarkdown, seedImageDirectory } from "./seed-images.ts";

const path = new URL(
  `../../../apps/web/public${seedImageDirectory}/CREDITS.md`,
  import.meta.url,
);
writeFileSync(path, seedCreditsMarkdown());
console.log(`Wrote ${path.pathname}`);
