import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@skateshop/db", "@skateshop/ui"],
};

export default nextConfig;
