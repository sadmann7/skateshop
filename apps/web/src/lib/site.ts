import { env } from "@skateshop/env/server";

export function getSiteUrl(rootDomain = env.ROOT_DOMAIN) {
  if (!rootDomain || rootDomain === "localhost") {
    return new URL("http://localhost:3000");
  }
  return new URL(`https://${rootDomain}`);
}
