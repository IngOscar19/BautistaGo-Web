import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Los paquetes del monorepo se publican como TypeScript fuente.
  transpilePackages: ["@bautistago/api-client", "@bautistago/ws-client", "@bautistago/ui"],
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
