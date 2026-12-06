export function getSiteUrl(rootDomain = process.env.ROOT_DOMAIN) {
  if (!rootDomain || rootDomain === "localhost") {
    return new URL("http://localhost:3000");
  }
  return new URL(`https://${rootDomain}`);
}

export const demoStoreSlug = "kickflip";
export const previewStoreSlugs = [demoStoreSlug, "rayo"];
