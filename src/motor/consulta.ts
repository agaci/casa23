import { eq } from "drizzle-orm";
import { estadoCheckin, type EstadoCheckin } from "@/checkin/bd";
import { definicoes, reservas, type CondicoesGravadas, type LinhaPreco } from "@/db/schema";
import type { Dia } from "@/lib/datas";
import { libertarExpiradasSeHouver, type Bd } from "./bd";
import type { EstadoReserva } from "./estados";
import { hashToken } from "./token";

export type ReservaPublica = {
  codigo: string;
  estado: EstadoReserva;
  pago: boolean;
  entrada: Dia;
  saida: Dia;
  hospedes: number;
  totalCent: number | null;
  linhasPreco: LinhaPreco[] | null;
  prazo: Date | null;
  condicoes: CondicoesGravadas | null;
  pagamento: { iban: string | null; mbway: string | null } | null;
  /** Só com a reserva confirmada (ou concluída) e paga. Nunca antes. */
  chegada: { morada: string | null; indicacoes: string | null; mapaUrl: string | null } | null;
  whatsapp: string | null;
  /** Check-in online: só com a reserva confirmada (ou concluída) e paga. */
  checkin: EstadoCheckin | null;
};

/** Id da reserva a partir do token da ligação (para as acções da página do hóspede). */
export async function idPorToken(bd: Bd, token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [r] = await bd.select({ id: reservas.id }).from(reservas).where(eq(reservas.tokenHash, hashToken(token)));
  return r?.id ?? null;
}

/** A morada exacta só é revelada com a reserva confirmada e paga (modalidades A e C). */
export function revelaMorada(estado: EstadoReserva, pago: boolean): boolean {
  return pago && (estado === "confirmada" || estado === "concluida");
}

/**
 * Reserva vista pelo hóspede, a partir do token da ligação. Antes, liberta prazos expirados
 * (sem esperar pela tarefa agendada), para a página mostrar sempre o estado certo.
 */
export async function reservaPorToken(bd: Bd, token: string, agora = new Date()): Promise<ReservaPublica | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;

  await libertarExpiradasSeHouver(bd, agora);

  const [r] = await bd.select().from(reservas).where(eq(reservas.tokenHash, hashToken(token)));
  if (!r) return null;
  const [defs] = await bd.select().from(definicoes).where(eq(definicoes.id, 1));
  const pago = r.estadoPagamento === "pago";
  const porPagar = (r.estado === "confirmada" || r.estado === "pendente") && !pago;

  return {
    codigo: r.codigo,
    estado: r.estado,
    pago,
    entrada: r.entrada,
    saida: r.saida,
    hospedes: r.hospedes,
    totalCent: r.totalCent,
    linhasPreco: r.linhasPreco,
    prazo: r.prazo,
    condicoes: r.condicoes,
    pagamento: porPagar ? { iban: defs?.iban ?? null, mbway: defs?.mbway ?? null } : null,
    chegada: revelaMorada(r.estado, pago)
      ? { morada: defs?.morada ?? null, indicacoes: defs?.indicacoesChegada ?? null, mapaUrl: defs?.moradaMapaUrl ?? null }
      : null,
    whatsapp: defs?.whatsapp ?? null,
    checkin: revelaMorada(r.estado, pago) ? await estadoCheckin(bd, r.id) : null,
  };
}
