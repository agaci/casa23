import type { MetadataRoute } from "next";
import { casa } from "@/content/casa";
import { LINGUA, routing } from "@/i18n/routing";
import { caminho, type PaginaFixa } from "@/lib/metadados";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const paginas: PaginaFixa[] = ["/", "/a-casa", "/experiencia"];
  // Termos e privacidade só entram quando deixarem de ser rascunho.
  if (!casa.legalEmRascunho) paginas.push("/termos", "/privacidade");

  return paginas.flatMap((p) =>
    routing.locales.map((locale) => ({
      url: base + caminho(locale, p),
      alternates: {
        languages: Object.fromEntries(routing.locales.map((l) => [LINGUA[l], base + caminho(l, p)])),
      },
    })),
  );
}
