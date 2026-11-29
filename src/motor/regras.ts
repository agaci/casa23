import { partes, somarDias, somarMeses, noitesEntre, type Dia } from "@/lib/datas";
import { estadiaMinimaPara, temPrecos, type Tarifario } from "./precos";

// Regras de um pedido de estadia, antes de tocar na disponibilidade.

/** Lotação publicada no site. 5 ou 6 pessoas só por reserva manual (sofá-cama, nunca publicado). */
export const LOTACAO_SITE = 4;
export const LOTACAO_MANUAL = 6;

export type ErroEstadia =
  | "datas_invalidas"
  | "saida_antes_entrada"
  | "antecedencia"
  | "horizonte"
  | "estadia_minima"
  | "hospedes"
  | "sem_precos";

export type Limites = {
  /** Hoje, em Lisboa. */
  hoje: Dia;
  antecedenciaDias: number;
  horizonteMeses: number;
};

export function dataValida(dia: string): boolean {
  try {
    const [a, m, d] = partes(dia);
    const data = new Date(Date.UTC(a, m - 1, d));
    return data.getUTCFullYear() === a && data.getUTCMonth() === m - 1 && data.getUTCDate() === d;
  } catch {
    return false;
  }
}

/** Primeira data de entrada aceite no site. */
export function primeiraEntrada(l: Limites): Dia {
  return somarDias(l.hoje, l.antecedenciaDias);
}

/** Última data de entrada aceite no site (a regra dos 12 meses aplica-se à entrada). */
export function ultimaEntrada(l: Limites): Dia {
  return somarMeses(l.hoje, l.horizonteMeses);
}

/**
 * Erros de um pedido (lista vazia = válido).
 * Reservas manuais (painel): só datas válidas e até 6 hóspedes; o proprietário decide o resto.
 */
export function validarEstadia(
  pedido: { entrada: string; saida: string; hospedes: number },
  origem: "site" | "manual",
  limites: Limites,
  tarifario: Tarifario,
): ErroEstadia[] {
  const { entrada, saida, hospedes } = pedido;
  if (!dataValida(entrada) || !dataValida(saida)) return ["datas_invalidas"];
  if (saida <= entrada) return ["saida_antes_entrada"];

  const erros: ErroEstadia[] = [];
  const maximo = origem === "site" ? LOTACAO_SITE : LOTACAO_MANUAL;
  if (!Number.isInteger(hospedes) || hospedes < 1 || hospedes > maximo) erros.push("hospedes");
  if (origem === "manual") return erros;

  if (!temPrecos(tarifario)) erros.push("sem_precos");
  if (entrada < primeiraEntrada(limites)) erros.push("antecedencia");
  if (entrada > ultimaEntrada(limites)) erros.push("horizonte");
  if (noitesEntre(entrada, saida) < estadiaMinimaPara(entrada, tarifario)) erros.push("estadia_minima");
  return erros;
}
