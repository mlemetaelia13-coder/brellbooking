import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@brellbook/tokens", "@brellbook/ui"],
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
