import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Balestra", template: "%s · Balestra" },
  description: "Balestra Spor Kulübü yönetim ve veli uygulaması",
  appleWebApp: { capable: true, title: "Balestra", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#1e3a8a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
