"use client";

import { useLocale, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { Fragment, type ComponentProps } from "react";
import { cn } from "cn";
import { Link, usePathname } from "@/i18n/navigation";
import { LINGUA, routing, type Pathname } from "@/i18n/routing";

/** PT · EN · ES — muda de idioma mantendo a página. */
export function Idiomas({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname() as Pathname;
  const params = useParams();
  // Páginas com parâmetros (a da reserva): manter o token ao mudar de idioma.
  const href = (
    pathname === "/reserva/[token]" ? { pathname, params: { token: String(params.token ?? "") } } : pathname
  ) as ComponentProps<typeof Link>["href"];
  const t = useTranslations("Idiomas");

  return (
    <nav aria-label={t("rotulo")} className={cn("flex items-center text-sm text-texto-secundario", className)}>
      {routing.locales.map((l, i) => (
        <Fragment key={l}>
          {i > 0 && <span aria-hidden="true">·</span>}
          <Link
            href={href}
            locale={l}
            lang={LINGUA[l]}
            hrefLang={LINGUA[l]}
            aria-current={l === locale ? "true" : undefined}
            className={cn(
              "inline-flex min-h-toque min-w-toque items-center justify-center font-medium text-texto-secundario no-underline hover:text-carvao",
              l === locale && "font-bold text-carvao",
            )}
          >
            {l.toUpperCase()}
            <span className="sr-only">, {t(l)}</span>
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
