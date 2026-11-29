import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/schema";
import { definicoes, epocas, ocupacoes, precosDia, type Periodo } from "@/db/schema";
import type { Dia } from "@/lib/datas";
import { enfileirarEmails } from "@/emails/fila";
import type { Tarifario } from "./precos";

// Acesso à base de dados do motor. Recebe a ligação por parâmetro (testável com uma base de testes).

export type Bd = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Bd["transaction"]>[0]>[0];
export type Executor = Bd | Tx;

export type Definicoes = typeof definicoes.$inferSelect;

export async function lerDefinicoes(ex: Executor): Promise<Definicoes> {
  const [linha] = await ex.select().from(definicoes).where(eq(definicoes.id, 1));
  if (!linha) throw new Error("Falta a linha das definições (migração 0002)");
  return linha;
}

export async function lerTarifario(ex: Executor, defs?: Definicoes): Promise<Tarifario> {
  const d = defs ?? (await lerDefinicoes(ex));
  const [listaEpocas, especiais] = await Promise.all([
    ex.select().from(epocas).orderBy(asc(sql`lower(${epocas.periodo})`)),
    ex.select().from(precosDia),
  ]);
  return {
    precoBaseCent: d.precoBaseCent,
    precoFimDeSemanaCent: d.precoFimDeSemanaCent,
    limpezaCent: d.limpezaCent ?? 0,
    estadiaMinima: d.estadiaMinima,
    epocas: listaEpocas.map((e) => ({
      nome: e.nome,
      inicio: e.periodo.inicio,
      fim: e.periodo.fim,
      precoNoiteCent: e.precoNoiteCent,
      estadiaMinima: e.estadiaMinima,
    })),
    diasEspeciais: new Map(especiais.map((p) => [p.dia, p.precoCent])),
  };
}

/** Períodos das ocupações activas que tocam [desde, ate). */
export async function periodosOcupados(ex: Executor, desde: Dia, ate: Dia): Promise<Periodo[]> {
  const linhas = await ex
    .select({ periodo: ocupacoes.periodo })
    .from(ocupacoes)
    .where(and(eq(ocupacoes.activa, true), sql`${ocupacoes.periodo} && daterange(${desde}::date, ${ate}::date)`));
  return linhas.map((l) => l.periodo);
}

/**
 * Liberta as retenções cujo prazo já passou (pedidos sem resposta, pagamentos online por concluir):
 * a reserva passa a expirada e a ocupação fica inactiva. Corre dentro de cada operação de reserva,
 * além da tarefa agendada (fase 5).
 */
export async function libertarExpiradas(ex: Executor, agora: Date): Promise<string[]> {
  const ids: string[] = [];
  for (const estado of ["pendente", "em_pagamento"] as const) {
    const expiradas = await ex
      .update(schema.reservas)
      .set({ estado: "expirada", actualizadaEm: agora })
      .where(and(eq(schema.reservas.estado, estado), lt(schema.reservas.prazo, agora)))
      .returning({ id: schema.reservas.id });
    for (const { id } of expiradas) {
      ids.push(id);
      await ex.update(ocupacoes).set({ activa: false }).where(eq(ocupacoes.reservaId, id));
      await ex.insert(schema.historico).values({ reservaId: id, evento: "expirada", quando: agora, detalhe: { de: estado } });
      // Pedido sem resposta (A): o hóspede é avisado. Pagamento online por concluir (B, v2): sem email.
      if (estado === "pendente") await enfileirarEmails(ex, id, ["pedido_expirado"]);
    }
  }
  if (ids.length) await marcarAirbnbPorActualizar(ex);
  return ids;
}

/** As datas ocupadas mudaram: o Airbnb tem de ler de novo o calendário (aviso no Hoje até "Já actualizei"). */
export async function marcarAirbnbPorActualizar(ex: Executor): Promise<void> {
  await ex.update(definicoes).set({ airbnbPorActualizar: true }).where(eq(definicoes.id, 1));
}

/** Código de erro do PostgreSQL, também quando vem embrulhado pelo Drizzle (DrizzleQueryError.cause). */
export function codigoErroPg(e: unknown): string | undefined {
  for (let x: unknown = e; x && typeof x === "object"; x = (x as { cause?: unknown }).cause) {
    const codigo = (x as { code?: unknown }).code;
    if (typeof codigo === "string") return codigo;
  }
  return undefined;
}

/** Violação da restrição de exclusão (datas sobrepostas). */
export const PG_SOBREPOSICAO = "23P01";
/** Violação de unicidade. */
export const PG_DUPLICADO = "23505";

/**
 * Serializa as operações que mexem no calendário (reservas, bloqueios, importação do Airbnb).
 * Sem isto, várias inserções sobrepostas em simultâneo podem acabar em impasse (40P01) ao verificar
 * a restrição de exclusão. A restrição continua a ser a garantia; o bloqueio só ordena a fila.
 * Dura até ao fim da transacção.
 */
export async function bloquearCalendario(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('casa23:calendario'))`);
}

/** Liberta prazos expirados se houver algum (consulta rápida primeiro; só bloqueia o calendário se for preciso). */
export async function libertarExpiradasSeHouver(bd: Bd, agora = new Date()): Promise<void> {
  const [algum] = await bd
    .select({ id: schema.reservas.id })
    .from(schema.reservas)
    .where(and(inArray(schema.reservas.estado, ["pendente", "em_pagamento"]), lt(schema.reservas.prazo, agora)))
    .limit(1);
  if (!algum) return;
  await bd.transaction(async (tx) => {
    await bloquearCalendario(tx);
    await libertarExpiradas(tx, agora);
  });
}

/**
 * Modalidade em vigor para reservas novas. Com o Airbnb ligado mas sem leitura com sucesso há mais
 * do que airbnbAtrasoMin (p: 60 min), B e C passam temporariamente a A (pedido que o proprietário confirma).
 */
export function modalidadeEfectiva(defs: Definicoes, agora = new Date()): "A" | "B" | "C" {
  if (defs.modalidade === "A" || !defs.airbnbIcalUrl) return defs.modalidade;
  const atrasado = !defs.airbnbLidoEm || agora.getTime() - defs.airbnbLidoEm.getTime() > defs.airbnbAtrasoMin * 60_000;
  return atrasado ? "A" : defs.modalidade;
}

/** O Airbnb está ligado e sem leitura com sucesso há demasiado tempo? */
export function airbnbAtrasado(defs: Definicoes, agora = new Date()): boolean {
  if (!defs.airbnbIcalUrl) return false;
  return !defs.airbnbLidoEm || agora.getTime() - defs.airbnbLidoEm.getTime() > defs.airbnbAtrasoMin * 60_000;
}
