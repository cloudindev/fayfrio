import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

// Fuentes servidas desde el propio servidor (paquete `geist`), sin llamadas a Google Fonts.

export const metadata: Metadata = {
  title: { default: "FayFrio KPI", template: "%s · FayFrio KPI" },
  description: "Indicadores de calidad y bonificaciones de choferes de FayFrio.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
