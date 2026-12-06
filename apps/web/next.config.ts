import type { NextConfig } from "next";

import { demoImageUrls } from "@skateshop/db/seed-images";

function getUploadthingAppId() {
  const token = process.env.UPLOADTHING_TOKEN;
  if (!token) return null;
  try {
    const { appId } = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    return typeof appId === "string" ? appId : null;
  } catch {
    return null;
  }
}

const uploadthingAppId = getUploadthingAppId();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["@skateshop/db", "@skateshop/ui"],
  images: {
    remotePatterns: [
      ...(uploadthingAppId
        ? [new URL(`https://${uploadthingAppId}.ufs.sh/f/**`)]
        : []),
      ...demoImageUrls.map((url) => new URL(url)),
    ],
  },
};

export default nextConfig;
