import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["pt", "en", "es"],
  defaultLocale: "pt",
  // PT sem prefixo (/a-casa); EN e ES com prefixo (/en/the-house, /es/la-casa).
  localePrefix: "as-needed",
  // Endereços traduzidos. A chave é o endereço interno (pasta em src/app/[locale]).
  pathnames: {
    "/": "/",
    "/a-casa": { pt: "/a-casa", en: "/the-house", es: "/la-casa" },
    "/experiencia": { pt: "/experiencia", en: "/experience", es: "/experiencia" },
    "/termos": { pt: "/termos", en: "/terms", es: "/terminos" },
    "/privacidade": { pt: "/privacidade", en: "/privacy", es: "/privacidad" },
    "/reservar": { pt: "/reservar", en: "/book", es: "/reservar" },
    "/reserva/[token]": { pt: "/reserva/[token]", en: "/booking/[token]", es: "/reserva/[token]" },
    "/tokens": "/tokens",
  },
});

export type Locale = (typeof routing.locales)[number];
export type Pathname = keyof typeof routing.pathnames;

/** Código de idioma completo, para `lang` e `Intl`. */
export const LINGUA: Record<Locale, string> = { pt: "pt-PT", en: "en", es: "es" };
