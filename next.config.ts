import type { NextConfig } from "next";

// Every page shows one signed-in person's data, so the generator's shared
// caching options (cacheComponents, partialPrefetching) are deliberately off.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
