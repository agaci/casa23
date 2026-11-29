import { instanteEmLisboa, somarDias, type Dia } from "@/lib/datas";

/**
 * Até quando o cancelamento tem reembolso total: 23:59:59 (hora de Lisboa) do dia que fica
 * `dias` antes da entrada. Ex.: entrada a 11 Dez, 7 dias → 4 Dez às 23:59:59.
 */
export function reembolsoTotalAte(entrada: Dia, dias: number): Date {
  return instanteEmLisboa(somarDias(entrada, -dias), "23:59:59");
}

export function somarMinutos(instante: Date, minutos: number): Date {
  return new Date(instante.getTime() + minutos * 60_000);
}
