import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { Idiomas } from "./idiomas";
import { MENU, RESERVAR } from "./ligacoes";
import { MenuMovel } from "./menu-movel";

export async function Cabecalho() {
  const t = await getTranslations("Navegacao");
  const itens = MENU.map((m) => ({ href: m.href, texto: t(m.chave) }));

  return (
    <header className="flex items-center justify-between gap-4 px-5 py-3 md:flex-wrap md:px-[5%] md:py-[18px]">
      <Link
        href="/"
        aria-label={t("inicio")}
        className="inline-flex min-h-toque items-center font-heading text-2xl font-medium text-carvao no-underline md:text-[28px]"
      >
        Casa 23
      </Link>

      <nav aria-label={t("rotulo")} className="hidden lg:block">
        <ul className="flex flex-wrap items-center gap-x-8 gap-y-2 font-medium">
          {itens.map((i) => (
            <li key={i.texto}>
              <Link
                href={i.href}
                className="inline-flex min-h-toque items-center text-carvao no-underline hover:text-eucalipto"
              >
                {i.texto}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center gap-2 md:gap-5">
        {/* Lê o endereço actual: em páginas com parâmetros (reserva) chega depois do resto. */}
        <Suspense fallback={<div className="h-toque w-[132px]" />}>
          <Idiomas className="text-[13px] md:text-sm" />
        </Suspense>
        <Link
          href={RESERVAR}
          className="hidden min-h-toque items-center rounded-full bg-poente px-7 font-bold text-white no-underline hover:bg-poente-escuro hover:text-white lg:inline-flex"
        >
          {t("reservar")}
        </Link>
        <MenuMovel
          itens={itens}
          reservar={{ href: RESERVAR, texto: t("reservar") }}
          rotulos={{ abrir: t("abrirMenu"), fechar: t("fecharMenu"), menu: t("menu"), nav: t("rotulo") }}
        />
      </div>
    </header>
  );
}
