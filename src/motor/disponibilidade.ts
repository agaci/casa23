import type { Periodo } from "@/db/schema";
import { noites, somarDias, type Dia } from "@/lib/datas";

// Disponibilidade a partir das ocupações activas (reservas, bloqueios e Airbnb).
// Uma noite ocupada é a que começa nesse dia. O dia de saída de uma estadia fica livre
// para entrada de outra: [entrada, saída) com o fim exclusivo.

/** Noites ocupadas em [desde, ate). */
export function noitesOcupadas(periodos: readonly Periodo[], desde: Dia, ate: Dia): Set<Dia> {
  const ocupadas = new Set<Dia>();
  for (const p of periodos) {
    const inicio = p.inicio > desde ? p.inicio : desde;
    const fim = p.fim < ate ? p.fim : ate;
    for (const n of noites(inicio, fim)) ocupadas.add(n);
  }
  return ocupadas;
}

/** Todas as noites de [entrada, saída) estão livres? */
export function estadiaLivre(entrada: Dia, saida: Dia, ocupadas: ReadonlySet<Dia>): boolean {
  return noites(entrada, saida).every((n) => !ocupadas.has(n));
}

/**
 * Pode entrar neste dia? Precisa de `minimo` noites seguidas livres a partir daí.
 * (Os limites de antecedência e de 12 meses verificam-se à parte, em regras.ts.)
 */
export function podeEntrar(dia: Dia, minimo: number, ocupadas: ReadonlySet<Dia>): boolean {
  return estadiaLivre(dia, somarDias(dia, minimo), ocupadas);
}

/** Última data de saída possível para uma entrada: o dia da primeira noite ocupada a seguir (ou `limite`). */
export function saidaMaxima(entrada: Dia, ocupadas: ReadonlySet<Dia>, limite: Dia): Dia {
  for (let d = entrada; d < limite; d = somarDias(d, 1)) if (ocupadas.has(d)) return d;
  return limite;
}
