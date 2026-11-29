import type { getTranslations } from "next-intl/server";
import { COMODIDADES, linhas, type Comodidade } from "@/content/opcoes-casa";
import type { Locale } from "@/i18n/routing";
import type { DadosPublicos } from "@/servidor/publico";

// Textos das opções da casa (Definições) no idioma da página: comodidades e regras.

type TCasa = Awaited<ReturnType<typeof getTranslations<"PaginaCasa">>>;

const CHAVE_COMODIDADE = {
  entrada: "comodidadeEntrada",
  cozinha: "comodidadeCozinha",
  maquinas: "comodidadeMaquinas",
  cafe: "comodidadeCafe",
  boasVindas: "comodidadeBoasVindas",
  wifi: "comodidadeWifi",
  ar: "comodidadeAr",
  tv: "comodidadeTv",
  estacionamento: "comodidadeEstacionamento",
  carregamento: "comodidadeCarregamento",
  roupa: "comodidadeRoupa",
} as const satisfies Record<Comodidade, string>;

/** Comodidades ligadas no painel, pela ordem do site, seguidas das escritas à mão. */
export function textosComodidades(t: TCasa, d: DadosPublicos, locale: Locale): string[] {
  return [
    ...COMODIDADES.filter((c) => d.comodidades.includes(c)).map((c) => t(CHAVE_COMODIDADE[c])),
    ...linhas(d.comodidadesOutras?.[locale]),
  ];
}

/** Regras da casa (animais, fumar, festas se definido) seguidas das escritas à mão. */
export function textosRegras(t: TCasa, d: DadosPublicos, locale: Locale): string[] {
  return [
    t("regraAnimais", { v: d.regras.animais }),
    t("regraFumar", { v: d.regras.fumar }),
    ...(d.regras.festas ? [t("regraFestas", { v: d.regras.festas })] : []),
    ...linhas(d.regrasOutras?.[locale]),
  ];
}

/** "sim"/"nao" para os textos com {x, select, ...}. */
export const simNao = (d: DadosPublicos, c: Comodidade) => (d.comodidades.includes(c) ? "sim" : "nao");
