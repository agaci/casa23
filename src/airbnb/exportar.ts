import { and, eq, inArray, or, sql } from "drizzle-orm";
import { ocupacoes, reservas } from "@/db/schema";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import type { Bd } from "@/motor/bd";
import { escreverIcal, type EventoExportado } from "./ical";

/**
 * O que o Airbnb vê da Casa 23: pedidos pendentes e reservas confirmadas (de qualquer origem que não o
 * próprio Airbnb) e os bloqueios do proprietário. Não leva as retenções do pagamento online (B) nem os
 * eventos que vieram do Airbnb (evita ecos). Só datas: sem nomes, emails, telefones ou códigos.
 */
export async function exportarCalendario(bd: Bd, agora = new Date()): Promise<string> {
  const desde = somarDias(diaEmLisboa(agora), -30);
  const linhas = await bd
    .select({ id: ocupacoes.id, periodo: ocupacoes.periodo, tipo: ocupacoes.tipo })
    .from(ocupacoes)
    .leftJoin(reservas, eq(reservas.id, ocupacoes.reservaId))
    .where(
      and(
        eq(ocupacoes.activa, true),
        sql`upper(${ocupacoes.periodo}) >= ${desde}::date`,
        or(eq(ocupacoes.tipo, "bloqueio"), and(eq(ocupacoes.tipo, "reserva"), inArray(reservas.estado, ["pendente", "confirmada", "concluida"]))),
      ),
    );
  const eventos: EventoExportado[] = linhas.map((l) => ({
    uid: `ocupacao-${l.id}`,
    inicio: l.periodo.inicio,
    fim: l.periodo.fim,
    tipo: l.tipo === "bloqueio" ? "bloqueio" : "reserva",
  }));
  return escreverIcal(eventos, agora);
}
