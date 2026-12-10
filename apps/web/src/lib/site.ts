import { env } from "@skateshop/env/server";
export function getSiteUrl(rootDomain = env.ROOT_DOMAIN) {
  if (!rootDomain || rootDomain === "localhost") {
    return new URL("http://localhost:3000");
  }
  return new URL(`https://${rootDomain}`);
}

export const demoStoreSlug = "kickflip";

export const landingSupportingLine =
  "On its own address, in the languages its buyers read, and paid straight into its own Stripe account.";
