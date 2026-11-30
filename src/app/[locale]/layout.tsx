import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { BarraReservar } from "@/components/site/barra-reservar";
import { Cabecalho } from "@/components/site/cabecalho";
import { RESERVAR } from "@/components/site/ligacoes";
import { EstiloFotos, PrecoDesde } from "@/components/site/dinamico";
import { Rodape } from "@/components/site/rodape";
import { RegistarSW } from "@/components/registar-sw";
import { LINGUA, routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/site";
import { fraunces, manrope } from "../fonts";
import { Suspense } from "react";
import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t("title"), template: "%s · Casa 23" },
    description: t("description"),
    // Instalável como app (manifesto e ícones em public/pwa; service worker em public/sw.js).
    manifest: "/pwa/manifest.webmanifest",
    appleWebApp: { capable: true, title: "Casa 23", statusBarStyle: "default" },
    icons: { apple: "/pwa/icone-apple-180.png" },
  };
}

export const viewport: Viewport = { themeColor: "#f7f5f0" };

export default async function SiteLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const tn = await getTranslations({ locale, namespace: "Navegacao" });
  const tb = await getTranslations({ locale, namespace: "BarraReservar" });

  return (
    <html lang={LINGUA[locale]} className={`${fraunces.variable} ${manrope.variable} antialiased`}>
      <body className="min-h-dvh">
        {/* Tom das fotografias escolhido no painel (até chegar, vale o inicial em globals.css). */}
        <Suspense>
          <EstiloFotos />
        </Suspense>
        <NextIntlClientProvider>
          <a
            href="#conteudo"
            className="sr-only z-50 rounded-md bg-carvao px-4 py-3 font-semibold text-cal focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
          >
            {tn("saltar")}
          </a>
          <Cabecalho />
          <main id="conteudo" tabIndex={-1} className="outline-none">
            {children}
          </main>
          <Rodape />
          <Suspense>
            <BarraReservar
            preco={
              <Suspense fallback="…">
                <PrecoDesde />
              </Suspense>
            }
            href={RESERVAR}
            rotulos={{ desde: tb("desde"), porNoite: tb("porNoite"), reservar: tn("reservar") }}
            />
          </Suspense>
        </NextIntlClientProvider>
        <RegistarSW />
      </body>
    </html>
  );
}
