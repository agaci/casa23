import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { eventosAirbnb, historico, hospedes, ocupacoes, reservas } from "@/db/schema";
import { bloquearCalendario, lerDefinicoes, type Bd } from "@/motor/bd";
import { hashToken, tokenDaReserva } from "@/motor/token";
import { sincronizarAirbnb } from "./sincronizar";

/**
 * Completa à mão uma reserva do Airbnb (o iCal só traz as datas): cria uma reserva de origem airbnb,
 * confirmada e paga pelo Airbnb, ligada ao evento. A ocupação continua a ser a do evento (tipo airbnb).
 * Se o evento for recriado ou mudar de datas, os dados ficam na reserva ligada ao mesmo UID.
 */
export async function completarReservaAirbnb(
  bd: Bd,
  eventoId: number,
  dados: { nome: string; hospedes: number; totalCent: number | null; email?: string | null; telemovel?: string | null; pais?: string | null; notas?: string | null },
  agora = new Date(),
): Promise<{ ok: true; reservaId: string } | { ok: false; erro: "nao_existe" | "ja_completa" }> {
  return bd.transaction(async (tx) => {
    await bloquearCalendario(tx);
    const [ev] = await tx.select().from(eventosAirbnb).where(eq(eventosAirbnb.id, eventoId)).for("update");
    if (!ev || ev.estado === "removido") return { ok: false, erro: "nao_existe" } as const;
    if (ev.reservaId) return { ok: false, erro: "ja_completa" } as const;

    const [hospede] = await tx
      .insert(hospedes)
      .values({ nome: dados.nome, email: dados.email ?? null, telemovel: dados.telemovel ?? null, pais: dados.pais ?? null })
      .returning({ id: hospedes.id });
    const id = randomUUID();
    await tx.insert(reservas).values({
      id,
      tokenHash: hashToken(tokenDaReserva(id)),
      hospedeId: hospede!.id,
      entrada: ev.periodo.inicio,
      saida: ev.periodo.fim,
      hospedes: dados.hospedes,
      estado: "confirmada",
      estadoPagamento: "pago",
      modalidade: null,
      origem: "airbnb",
      idioma: "pt",
      totalCent: dados.totalCent,
      notas: dados.notas ?? null,
      criadaEm: agora,
      actualizadaEm: agora,
    });
    await tx.update(eventosAirbnb).set({ reservaId: id, marcadoBloqueio: false }).where(eq(eventosAirbnb.id, eventoId));
    await tx.update(ocupacoes).set({ reservaId: id }).where(eq(ocupacoes.eventoAirbnbId, eventoId));
    await tx.insert(historico).values({ reservaId: id, quando: agora, evento: "criada", detalhe: { origem: "airbnb" } });
    return { ok: true, reservaId: id } as const;
  });
}

/** O evento do Airbnb não é uma reserva (é um bloqueio feito no Airbnb): deixa de aparecer "por completar". */
export async function marcarEventoComoBloqueio(bd: Bd, eventoId: number): Promise<void> {
  await bd.update(eventosAirbnb).set({ marcadoBloqueio: true }).where(and(eq(eventosAirbnb.id, eventoId), sql`${eventosAirbnb.reservaId} is null`));
}

/**
 * Antes de aceitar um pedido: ler de novo o Airbnb (se estiver ligado) e ver se as datas do pedido
 * chocam com algum evento de lá. Uma leitura falhada não impede aceitar (as datas já estão retidas
 * pelo pedido e exportadas), mas fica dito ao proprietário.
 */
export async function verificarAirbnbAntesDeAceitar(
  bd: Bd,
  reservaId: string,
  { agora = new Date(), obter }: { agora?: Date; obter?: (url: string) => Promise<string> } = {},
): Promise<{ conflito: boolean; leitura: "ok" | "falhou" | "sem_ligacao" }> {
  const [r] = await bd.select({ entrada: reservas.entrada, saida: reservas.saida }).from(reservas).where(eq(reservas.id, reservaId));
  if (!r) return { conflito: false, leitura: "sem_ligacao" };
  const defs = await lerDefinicoes(bd);
  let leitura: "ok" | "falhou" | "sem_ligacao" = "sem_ligacao";
  if (defs.airbnbIcalUrl) {
    const s = await sincronizarAirbnb(bd, { agora, ...(obter ? { obter } : {}) });
    leitura = s.ok ? "ok" : "falhou";
  }
  return { conflito: await conflitoAirbnbEm(bd, r.entrada, r.saida), leitura };
}

/** Há um evento do Airbnb em conflito com estas datas? (usado antes de aceitar um pedido) */
export async function conflitoAirbnbEm(bd: Bd, entrada: string, saida: string): Promise<boolean> {
  const [c] = await bd
    .select({ id: eventosAirbnb.id })
    .from(eventosAirbnb)
    .where(and(eq(eventosAirbnb.estado, "conflito"), sql`${eventosAirbnb.periodo} && daterange(${entrada}::date, ${saida}::date)`))
    .limit(1);
  return !!c;
}
