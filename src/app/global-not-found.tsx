import type { Metadata } from "next";
import ptMsg from "../../messages/pt.json";
import enMsg from "../../messages/en.json";
import esMsg from "../../messages/es.json";
import { LINGUA, routing, type Locale } from "@/i18n/routing";
import { fraunces, manrope } from "./fonts";
import "./globals.css";

// 404 de todos os endereços sem página (ex.: /nada, /en/nada, /x.php, /admin/nada).
// Com o layout raiz em [locale], é a única forma de o Next responder 404 em HTML completo.
// É gerado na compilação (não sabe o idioma do pedido): mostra a mensagem nos três idiomas.

const textos: Record<Locale, (typeof ptMsg)["NaoEncontrada"]> = {
  pt: ptMsg.NaoEncontrada,
  en: enMsg.NaoEncontrada,
  es: esMsg.NaoEncontrada,
};
const inicio: Record<Locale, string> = { pt: "/", en: "/en", es: "/es" };

export const metadata: Metadata = {
  title: routing.locales.map((l) => textos[l].metaTitulo).join(" · ") + " · Casa 23",
  robots: { index: false },
};

export default function GlobalNotFound() {
  return (
    <html lang={LINGUA.pt} className={`${fraunces.variable} ${manrope.variable} antialiased`}>
      <body className="min-h-dvh">
        <main className="mx-auto flex min-h-dvh max-w-[640px] flex-col justify-center gap-10 px-5 py-20">
          <p className="font-heading text-2xl font-medium">Casa 23</p>
          {routing.locales.map((l, i) => (
            <section key={l} lang={LINGUA[l]} className="flex flex-col gap-3">
              {i === 0 ? (
                <h1 className="text-[34px] leading-[1.1] md:text-[44px]">{textos[l].titulo}</h1>
              ) : (
                <h2 className="text-[26px] leading-[1.15] md:text-[32px]">{textos[l].titulo}</h2>
              )}
              <p className="text-texto-secundario">{textos[l].texto}</p>
              <a
                href={inicio[l]}
                className="inline-flex min-h-toque items-center self-start font-bold"
              >
                {textos[l].voltar}
              </a>
            </section>
          ))}
        </main>
      </body>
    </html>
  );
}
