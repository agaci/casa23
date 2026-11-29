import type { Metadata } from "next";
import { imagemPartilha } from "@/content/fotos";
import { getPathname } from "@/i18n/navigation";
import { LINGUA, routing, type Locale, type Pathname } from "@/i18n/routing";

/** Páginas sem parâmetros (as que têm metadados de SEO, canónico e hreflang). */
export type PaginaFixa = Exclude<Pathname, "/reserva/[token]">;

/** Endereço público de uma página num idioma (com o prefixo e o caminho traduzido). */
export function caminho(locale: Locale, pathname: PaginaFixa): string {
  return getPathname({ locale, href: pathname });
}

/** Metadados de uma página: título, descrição, canónico, hreflang e partilha. */
export function metadadosDaPagina({
  locale,
  pathname,
  titulo,
  descricao,
  indexar = true,
}: {
  locale: Locale;
  pathname: PaginaFixa;
  /** Sem título: usa o título por omissão do site. */
  titulo?: string;
  descricao: string;
  indexar?: boolean;
}): Metadata {
  const languages: Record<string, string> = {};
  for (const l of routing.locales) languages[LINGUA[l]] = caminho(l, pathname);
  languages["x-default"] = caminho(routing.defaultLocale, pathname);

  return {
    ...(titulo ? { title: titulo } : {}),
    description: descricao,
    alternates: { canonical: caminho(locale, pathname), languages },
    openGraph: {
      type: "website",
      siteName: "Casa 23",
      locale: LINGUA[locale].replace("-", "_"),
      url: caminho(locale, pathname),
      ...(titulo ? { title: titulo } : {}),
      description: descricao,
      ...(imagemPartilha ? { images: [{ url: imagemPartilha, width: 1200, height: 630 }] } : {}),
    },
    ...(indexar ? {} : { robots: { index: false, follow: true } }),
  };
}
