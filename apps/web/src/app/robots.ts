import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/account",
        "/dashboard",
        "/checkout",
        "/s/*/checkout",
        "/orders/",
        "/s/*/orders/",
        "/sign-in",
        "/sign-up",
      ],
    },
    sitemap: new URL("/sitemap.xml", getSiteUrl()).href,
  };
}
