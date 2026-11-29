"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "cn";
import type { Locale } from "@/i18n/routing";
import { grelhaDoMes, mesDe, mesSeguinte, noitesEntre, type Dia, type Mes } from "@/lib/datas";
import { dataPorExtenso, diasDaSemana, nomeDoMes } from "@/lib/formatar";
import { estadiaLivre, podeEntrar } from "@/motor/disponibilidade";

export type RegrasCalendario = {
  primeiraEntrada: Dia;
  ultimaEntrada: Dia;
  ocupadas: ReadonlySet<Dia>;
  minimoPara: (entrada: Dia) => number;
};

/** Pode-se entrar neste dia (limites, noite livre e espaço para a estadia mínima)? */
export function entradaPossivel(dia: Dia, r: RegrasCalendario): boolean {
  return dia >= r.primeiraEntrada && dia <= r.ultimaEntrada && podeEntrar(dia, r.minimoPara(dia), r.ocupadas);
}

/** Pode-se sair neste dia, com esta entrada? (O dia de saída pode ter a noite ocupada.) */
export function saidaPossivel(entrada: Dia, dia: Dia, r: RegrasCalendario): boolean {
  return dia > entrada && noitesEntre(entrada, dia) >= r.minimoPara(entrada) && estadiaLivre(entrada, dia, r.ocupadas);
}

type Props = {
  locale: Locale;
  regras: RegrasCalendario;
  entrada: Dia | null;
  saida: Dia | null;
  aoEscolher: (dia: Dia) => void;
};

/** Calendário do passo 1. Telemóvel: um mês; computador: dois. */
export function CalendarioEscolha({ locale, regras, entrada, saida, aoEscolher }: Props) {
  const t = useTranslations("Reservar");
  const primeiroMes = mesDe(regras.primeiraEntrada);
  const ultimoMes = mesDe(regras.ultimaEntrada);
  const [mes, setMes] = useState<Mes>(() => (entrada ? mesDe(entrada) : primeiroMes));
  const chave = (m: Mes) => m.ano * 12 + m.mes;
  const podeRecuar = chave(mes) > chave(primeiroMes);
  const podeAvancar = chave(mes) < chave(ultimoMes);
  const aEscolherSaida = entrada !== null && saida === null;
  const semana = diasDaSemana(locale);

  const navegacao =
    "inline-flex size-toque items-center justify-center rounded-full text-carvao hover:bg-areia-clara disabled:opacity-30";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <button type="button" className={navegacao} disabled={!podeRecuar} onClick={() => setMes(mesSeguinte(mes, -1))} aria-label={t("mesAnterior")}>
          <ChevronLeftIcon aria-hidden="true" className="size-6" />
        </button>
        <p aria-live="polite" className="sr-only">
          {aEscolherSaida ? t("escolhaSaida") : t("escolhaEntrada")}
        </p>
        <button type="button" className={navegacao} disabled={!podeAvancar} onClick={() => setMes(mesSeguinte(mes, 1))} aria-label={t("mesSeguinte")}>
          <ChevronRightIcon aria-hidden="true" className="size-6" />
        </button>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {[mes, mesSeguinte(mes, 1)].map((m, i) => (
          <table key={chave(m)} className={cn("w-full border-separate border-spacing-1 text-center", i === 1 && "hidden md:table")}>
            <caption className="caption-top pb-2 font-heading text-[22px]">{nomeDoMes(locale, m)}</caption>
            <thead>
              <tr>
                {semana.map((d) => (
                  <th key={d.longo} scope="col" className="text-[13px] font-normal text-texto-secundario">
                    <abbr title={d.longo} className="no-underline">
                      {d.curto}
                    </abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grelhaDoMes(m).map((semanaDias, s) => (
                <tr key={s}>
                  {semanaDias.map((dia, j) => {
                    if (!dia) return <td key={j} />;
                    const ocupado = regras.ocupadas.has(dia);
                    const escolhivel = aEscolherSaida
                      ? saidaPossivel(entrada, dia, regras) || entradaPossivel(dia, regras)
                      : entradaPossivel(dia, regras);
                    const eEntrada = dia === entrada;
                    const eSaida = dia === saida;
                    const noIntervalo = entrada !== null && saida !== null && dia > entrada && dia < saida;
                    const pareceOcupado = ocupado && !(aEscolherSaida && saidaPossivel(entrada, dia, regras)) && !eSaida;
                    const estado = [
                      eEntrada && t("diaEntrada"),
                      eSaida && t("diaSaida"),
                      pareceOcupado && t("diaOcupado"),
                      !escolhivel && !pareceOcupado && !eEntrada && !eSaida && t("diaIndisponivel"),
                    ]
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <td key={dia} className="p-0">
                        <button
                          type="button"
                          data-dia={dia}
                          disabled={!escolhivel && !eEntrada}
                          aria-pressed={eEntrada || eSaida}
                          aria-label={`${dataPorExtenso(locale, dia)}${estado ? `, ${estado}` : ""}`}
                          onClick={() => aoEscolher(dia)}
                          className={cn(
                            "h-11 w-full rounded-sm text-[15px] tabular-nums transition-colors",
                            "focus-visible:ring-2 focus-visible:ring-eucalipto focus-visible:outline-none",
                            escolhivel && "bg-cal text-carvao hover:bg-areia-clara",
                            !escolhivel && "cursor-default text-ocupado-texto",
                            pareceOcupado && "bg-ocupado line-through",
                            noIntervalo && "bg-areia-clara",
                            (eEntrada || eSaida) && "bg-eucalipto font-bold text-white hover:bg-eucalipto",
                          )}
                        >
                          {Number(dia.slice(8))}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </div>
  );
}
