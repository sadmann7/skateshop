import type { NextConfig } from "next";

import { env } from "@skateshop/env/server";

function getUploadthingAppId() {
  const token = env.UPLOADTHING_TOKEN;
  if (!token) return null;
  try {
    const { appId } = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    return typeof appId === "string" ? appId : null;
  } catch {
    return null;
  }
}

const uploadthingAppId = getUploadthingAppId();
const frameAncestors = "frame-ancestors 'self'";

// Production rows seeded before the seed images moved to public/ point here until the next re-seed.
const previousSeedImageUrls = [
  "https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?w=1600&q=80",
  "https://images.unsplash.com/photo-1531565637446-32307b194362?w=1600&q=80",
  "https://images.unsplash.com/photo-1547447134-cd3f5c716030?w=1600&q=80",
  "https://images.unsplash.com/photo-1564982752979-3f7bc974d29a?w=1600&q=80",
  "https://upload.wikimedia.org/wikipedia/commons/9/98/Skateboard-truck.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/c/ce/Number-608_miniature_bearings.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/Three_Skateboard_wheels.jpg/960px-Three_Skateboard_wheels.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/2/25/Skateboard_on_side.JPG/960px-Skateboard_on_side.JPG",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Skateboard_wheels_from_the_back.jpg/960px-Skateboard_wheels_from_the_back.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/Skateboard_upside.jpg/960px-Skateboard_upside.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Grip_tape_Skateboard.jpg/960px-Grip_tape_Skateboard.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/Skateboard_backside.jpg/960px-Skateboard_backside.jpg",
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A saved dev cache makes pages reload in a loop after a restart: https://github.com/vercel/next.js/issues/100267.
    turbopackFileSystemCacheForDev: false,
  },
  transpilePackages: ["@skateshop/db", "@skateshop/env", "@skateshop/ui"],
  images: {
    // The image optimizer replaces the global CSP with its own policy.
    contentSecurityPolicy: `script-src 'none'; frame-src 'none'; sandbox; ${frameAncestors}`,
    remotePatterns: [
      ...(uploadthingAppId
        ? [new URL(`https://${uploadthingAppId}.ufs.sh/f/**`)]
        : []),
      ...previousSeedImageUrls.map((url) => new URL(url)),
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: frameAncestors },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/dashboard/:slug/settings",
        destination: "/dashboard/:slug/settings/general",
        permanent: false,
      },
      {
        source: "/dashboard/:slug/settings/:page(api-keys|webhooks)/:path*",
        destination: "/dashboard/:slug/settings/developers/:page/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
