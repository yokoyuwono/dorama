import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone server bundle for the Docker image.
  output: "standalone",
  // Native / binary deps stay outside the bundle.
  serverExternalPackages: ["better-sqlite3", "sharp", "bullmq", "ioredis"],
  // Cache Components is off on purpose: every page here is per-user, dynamic data.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
