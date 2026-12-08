import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Balestra Veli",
    short_name: "Balestra",
    description: "Aidat ve ödemelerinizi takip edin",
    start_url: "/veli",
    display: "standalone",
    background_color: "#0f3a78",
    theme_color: "#1e3a8a",
    icons: [
      { src: "/logo-192.png", sizes: "192x192", type: "image/png" },
      { src: "/logo-512.png", sizes: "512x512", type: "image/png" },
      { src: "/logo-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
