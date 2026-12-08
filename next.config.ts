import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // ClubON dışa aktarım dosyası (~2 MB) panelden yüklenebilsin
    serverActions: { bodySizeLimit: "4mb" },
  },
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
