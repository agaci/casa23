"use client";

import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { useId, useState, useSyncExternalStore } from "react";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { ID_PESQUISA_TOPO } from "./ligacoes";

const subscreverNada = () => () => {};

/**
 * Datas e hóspedes no topo da página principal.
 * Abre o percurso de reserva com as datas escolhidas (funciona sem JavaScript: formulário GET).
 */
export function PesquisaTopo({ lotacao, antecedenciaDias = 1 }: { lotacao: number; antecedenciaDias?: number }) {
  const t = useTranslations("Topo");
  const id = useId();
  const [entrada, setEntrada] = useState("");
  // O dia mínimo depende de "hoje": calculado só no navegador, para não divergir do HTML do servidor.
  const minimo = useSyncExternalStore(
    subscreverNada,
    () => somarDias(diaEmLisboa(), antecedenciaDias),
    () => undefined,
  );
  const minimoSaida = entrada ? somarDias(entrada, 1) : minimo && somarDias(minimo, 1);

  const campo =
    "flex min-w-0 flex-col rounded-md bg-white px-3.5 pt-2 pb-0.5 text-[13px] text-texto-secundario md:flex-[1_1_180px] md:rounded-none md:bg-transparent md:pt-1.5 md:pb-0";
  const entradaTexto =
    "min-h-toque w-full min-w-0 border-0 bg-transparent p-0 text-base font-semibold text-carvao outline-none md:text-[17px]";

  return (
    <form
      id={ID_PESQUISA_TOPO}
      action={getPathname({ locale: useLocale() as Locale, href: "/reservar" })}
      method="get"
      aria-label={t("pesquisa")}
      className="grid scroll-mt-4 grid-cols-2 gap-2.5 md:flex md:flex-wrap md:items-stretch md:gap-3 md:rounded-xl md:bg-cal md:p-3.5"
    >
      <label htmlFor={`${id}-entrada`} className={`${campo} focus-within:ring-2 focus-within:ring-eucalipto`}>
        {t("entrada")}
        <input
          id={`${id}-entrada`}
          name="entrada"
          type="date"
          min={minimo}
          defaultValue=""
          onChange={(e) => setEntrada(e.target.value)}
          className={entradaTexto}
        />
      </label>
      <label
        htmlFor={`${id}-saida`}
        className={`${campo} focus-within:ring-2 focus-within:ring-eucalipto md:shadow-[inset_1px_0_0_var(--color-areia)]`}
      >
        {t("saida")}
        <input
          id={`${id}-saida`}
          name="saida"
          type="date"
          min={minimoSaida}
          onInput={(e) => {
            const v = e.currentTarget.value;
            e.currentTarget.setCustomValidity(entrada && v && v <= entrada ? t("erroSaida") : "");
          }}
          className={entradaTexto}
        />
      </label>
      <label
        htmlFor={`${id}-hospedes`}
        className={`${campo} col-span-2 focus-within:ring-2 focus-within:ring-eucalipto md:shadow-[inset_1px_0_0_var(--color-areia)]`}
      >
        {t("hospedes")}
        <select id={`${id}-hospedes`} name="hospedes" defaultValue="2" className={entradaTexto}>
          {Array.from({ length: lotacao }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {t("hospedesOpcao", { n })}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="col-span-2 min-h-13 rounded-full bg-poente px-6 text-base font-bold text-white hover:bg-poente-escuro md:min-h-14 md:flex-[0_1_260px] md:rounded-[14px] md:text-[17px]"
      >
        {t("verDisponibilidade")}
      </button>
    </form>
  );
}
