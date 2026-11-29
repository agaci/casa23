import type { LinhaPreco } from "@/db/schema";
import { diaDaSemana, noites, somarDias, type Dia } from "@/lib/datas";

// Preços da estadia. Tudo em cêntimos inteiros, calculado no servidor.
// Prioridade por noite (p): dia especial > época > fim-de-semana (noites de sexta e sábado) > base.

export type Epoca = {
  nome: string;
  /** Primeira noite da época. */
  inicio: Dia;
  /** Dia a seguir à última noite (exclusivo). */
  fim: Dia;
  precoNoiteCent: number;
  /** Estadia mínima própria, aplicada pela data de entrada (p). */
  estadiaMinima: number | null;
};

export type Tarifario = {
  /** Sem preço base, o site não aceita reservas. */
  precoBaseCent: number | null;
  precoFimDeSemanaCent: number | null;
  limpezaCent: number;
  estadiaMinima: number;
  epocas: Epoca[];
  diasEspeciais: ReadonlyMap<Dia, number>;
};

export function temPrecos(t: Tarifario): boolean {
  return t.precoBaseCent !== null;
}

export function epocaDe(noite: Dia, t: Tarifario): Epoca | undefined {
  return t.epocas.find((e) => noite >= e.inicio && noite < e.fim);
}

/** Preço de uma noite (a que começa em `noite`). `null` se ainda não há preços. */
export function precoDaNoite(noite: Dia, t: Tarifario): number | null {
  if (!temPrecos(t)) return null;
  const especial = t.diasEspeciais.get(noite);
  if (especial !== undefined) return especial;
  const epoca = epocaDe(noite, t);
  if (epoca) return epoca.precoNoiteCent;
  const semana = diaDaSemana(noite);
  if ((semana === 5 || semana === 6) && t.precoFimDeSemanaCent !== null) return t.precoFimDeSemanaCent;
  return t.precoBaseCent;
}

/** Estadia mínima para uma entrada nesse dia: a da época da noite de entrada, ou a geral. */
export function estadiaMinimaPara(entrada: Dia, t: Tarifario): number {
  return epocaDe(entrada, t)?.estadiaMinima ?? t.estadiaMinima;
}

export type Orcamento = {
  noites: number;
  /** Uma linha por grupo de noites com o mesmo preço, pela ordem em que aparecem; depois limpeza e taxas. */
  linhas: LinhaPreco[];
  totalCent: number;
};

/** Orçamento de [entrada, saída). `null` se ainda não há preços definidos. */
export function calcularOrcamento(entrada: Dia, saida: Dia, t: Tarifario): Orcamento | null {
  if (!temPrecos(t)) return null;
  const lista = noites(entrada, saida);
  if (lista.length === 0) throw new Error("A saída tem de ser depois da entrada");

  const grupos = new Map<number, number>(); // preço → noites (a ordem de inserção mantém-se)
  for (const n of lista) {
    const preco = precoDaNoite(n, t)!;
    grupos.set(preco, (grupos.get(preco) ?? 0) + 1);
  }

  const linhas: LinhaPreco[] = [...grupos].map(([precoNoiteCent, noitesGrupo]) => ({
    tipo: "noites",
    noites: noitesGrupo,
    precoNoiteCent,
    totalCent: noitesGrupo * precoNoiteCent,
  }));
  if (t.limpezaCent > 0) linhas.push({ tipo: "limpeza", totalCent: t.limpezaCent });
  // Taxa turística: preparada e desligada até confirmação com a Câmara de Mértola.

  return { noites: lista.length, linhas, totalCent: linhas.reduce((s, l) => s + l.totalCent, 0) };
}

/**
 * "Desde … por noite": o preço por noite mais baixo que é possível reservar em [desde, ate),
 * já com épocas e dias especiais, sem limpeza. `null` se não há preços.
 */
export function precoDesde(desde: Dia, ate: Dia, t: Tarifario): number | null {
  if (!temPrecos(t)) return null;
  let minimo: number | null = null;
  for (let d = desde; d < ate; d = somarDias(d, 1)) {
    const p = precoDaNoite(d, t)!;
    if (minimo === null || p < minimo) minimo = p;
  }
  return minimo;
}
