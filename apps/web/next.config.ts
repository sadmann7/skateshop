import type { NextConfig } from "next";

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
  transpilePackages: ["@skateshop/db", "@skateshop/ui"],
  images: {
    remotePatterns: [
      ...(uploadthingAppId
        ? [new URL(`https://${uploadthingAppId}.ufs.sh/f/**`)]
        : []),
      // The demo stores from `pnpm db:seed` use these images.
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/photo-*",
        search: "?w=1600&q=80",
      },
      new URL("https://upload.wikimedia.org/wikipedia/commons/**"),
    ],
  },
};

export default nextConfig;
