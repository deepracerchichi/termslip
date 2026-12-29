import type { NextConfig } from "next";

// Every page shows one signed-in person's data, so the generator's shared
// caching options (cacheComponents, partialPrefetching) are deliberately off.
const nextConfig: NextConfig = {
  // The PDF fonts are read at run time, so the host has to be told to ship them.
  outputFileTracingIncludes: { "/**": ["./src/assets/fonts/*"] },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
