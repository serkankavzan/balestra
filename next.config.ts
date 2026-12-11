import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Luca e-Arşiv şablonu sunucuda okunur
  outputFileTracingIncludes: {
    "/panel/faturalar/excel": ["./src/lib/luca/earsiv-sablon.xlsx"],
    "/api/kulup-belge/[kind]": ["./src/lib/forms/*.docx"],
  },
  experimental: {
    // Belge / fotoğraf yüklemeleri için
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
