import type { Metadata, Viewport } from "next";
import { fraunces, manrope } from "../fonts";
import { RegistarSW } from "@/components/registar-sw";
import "../globals.css";

// Dashboard: só em português e nunca indexado.
export const metadata: Metadata = {
  title: "Casa 23 · Painel",
  robots: { index: false, follow: false },
  // Instalável no ecrã inicial (telemóvel).
  manifest: "/painel/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Casa 23", statusBarStyle: "default" },
  icons: { apple: "/painel/icone-apple-180.png" },
};

export const viewport: Viewport = { themeColor: "#3e4a38" };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="pt-PT" className={`${fraunces.variable} ${manrope.variable} antialiased`}>
      <body className="min-h-dvh">
        {children}
        <RegistarSW />
      </body>
    </html>
  );
}
