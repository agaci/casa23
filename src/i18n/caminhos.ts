import { routing, type Locale } from "./routing";

// Endereços públicos construídos sem o Next (usados nos emails, também fora do servidor web).

/** Caminho público de uma página interna, com o prefixo do idioma quando é preciso (PT não leva). */
export function caminhoPublico(locale: Locale, interno: keyof typeof routing.pathnames, params: Record<string, string> = {}): string {
  const config = routing.pathnames[interno];
  let caminho: string = typeof config === "string" ? config : config[locale];
  for (const [k, v] of Object.entries(params)) caminho = caminho.replace(`[${k}]`, encodeURIComponent(v));
  const prefixo = locale === routing.defaultLocale ? "" : `/${locale}`;
  return caminho === "/" ? prefixo || "/" : `${prefixo}${caminho}`;
}

export function caminhoReserva(locale: Locale, token: string): string {
  return caminhoPublico(locale, "/reserva/[token]", { token });
}
