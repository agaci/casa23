import { and, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { reservas } from "@/db/schema";
import { enviarPendentes, type Transporte } from "@/emails/envio";
import { enfileirarEmails } from "@/emails/fila";
import { sincronizarAirbnb, type ResultadoSincronizacao } from "@/airbnb/sincronizar";
import { apagarCheckinsVencidos, avisarSiba } from "@/checkin/bd";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { lerDefinicoes, libertarExpiradasSeHouver, type Bd } from "@/motor/bd";
import { transitarReserva } from "@/motor/reservas";
import { aplicarConservacao, type RelatorioConservacao } from "./conservacao";

// Tarefas agendadas (de 5 em 5 minutos). Um bloqueio na base de dados impede duas rondas ao mesmo tempo.
// Os lembretes nunca se repetem: (reserva, tipo) é único na fila de emails.

export type RelatorioTarefas =
  | { ocupado: true }
  | {
      ocupado: false;
      expiradas: boolean;
      airbnb: ResultadoSincronizacao | "nao_devido" | "sem_ligacao";
      concluidas: number;
      canceladasAuto: number;
      lembretes: number;
      checkinsApagados: number;
      conservacao: RelatorioConservacao;
      emails: number;
    };

const CHAVE_BLOQUEIO = sql`hashtext('casa23:tarefas')`;

export async function correrTarefas(
  bd: Bd,
  {
    agora = new Date(),
    obterIcal,
    transporte,
    forcarAirbnb = false,
  }: { agora?: Date; obterIcal?: (url: string) => Promise<string>; transporte?: Transporte; forcarAirbnb?: boolean } = {},
): Promise<RelatorioTarefas> {
  // Bloqueio de sessão numa ligação própria: libertado no fim, mesmo que algo falhe.
  return bd.transaction(async (tx) => {
    const [{ obtido }] = (await tx.execute(sql`select pg_try_advisory_xact_lock(${CHAVE_BLOQUEIO}) as obtido`)).rows as [
      { obtido: boolean },
    ];
    if (!obtido) return { ocupado: true } as const;

    // As operações abaixo usam as suas próprias transacções (na ligação principal).
    await libertarExpiradasSeHouver(bd, agora);

    const defs = await lerDefinicoes(bd);
    let airbnb: Extract<RelatorioTarefas, { ocupado: false }>["airbnb"] = "sem_ligacao";
    if (defs.airbnbIcalUrl) {
      const devido = forcarAirbnb || !defs.airbnbLidoEm || agora.getTime() - defs.airbnbLidoEm.getTime() >= defs.airbnbIntervaloMin * 60_000 - 30_000;
      airbnb = devido ? await sincronizarAirbnb(bd, { agora, ...(obterIcal ? { obter: obterIcal } : {}) }) : "nao_devido";
    }

    const hoje = diaEmLisboa(agora);

    // Concluir as estadias que já terminaram.
    const terminadas = await bd
      .select({ id: reservas.id })
      .from(reservas)
      .where(and(eq(reservas.estado, "confirmada"), lte(reservas.saida, hoje)));
    let concluidas = 0;
    for (const r of terminadas) if ((await transitarReserva(bd, r.id, "concluida", agora)).ok) concluidas++;

    // Cancelamento automático (opcional, desligado por omissão): modalidade C sem pagamento no prazo.
    let canceladasAuto = 0;
    if (defs.cancelamentoAutomatico) {
      const atrasadas = await bd
        .select({ id: reservas.id })
        .from(reservas)
        .where(and(eq(reservas.estado, "confirmada"), eq(reservas.estadoPagamento, "por_pagar"), eq(reservas.modalidade, "C"), lt(reservas.prazo, agora)));
      for (const r of atrasadas) if ((await transitarReserva(bd, r.id, "cancelada", agora, { motivo: "sem pagamento no prazo" })).ok) canceladasAuto++;
    }

    // Lembretes.
    let lembretes = 0;
    const avisar = async (ids: { id: string }[], tipo: Parameters<typeof enfileirarEmails>[2][number]) => {
      for (const r of ids) {
        await enfileirarEmails(bd, r.id, [tipo]);
        lembretes++;
      }
    };
    const ate = (min: number) => new Date(agora.getTime() + min * 60_000);
    await avisar(
      await bd
        .select({ id: reservas.id })
        .from(reservas)
        .where(and(eq(reservas.estado, "pendente"), gte(reservas.prazo, agora), lte(reservas.prazo, ate(defs.avisoPrazoPedidoMin)))),
      "prop_prazo_pedido",
    );
    await avisar(
      await bd
        .select({ id: reservas.id })
        .from(reservas)
        .where(
          and(
            eq(reservas.estado, "confirmada"),
            eq(reservas.estadoPagamento, "por_pagar"),
            gte(reservas.prazo, agora),
            lte(reservas.prazo, ate(defs.avisoPrazoPagamentoMin)),
          ),
        ),
      "prop_prazo_pagamento",
    );
    // Chegada (com morada): só com a reserva paga, a partir de N dias antes da entrada.
    await avisar(
      await bd
        .select({ id: reservas.id })
        .from(reservas)
        .where(
          and(
            eq(reservas.estado, "confirmada"),
            eq(reservas.estadoPagamento, "pago"),
            inArray(reservas.origem, ["site", "manual"]),
            gte(reservas.entrada, hoje),
            lte(reservas.entrada, somarDias(hoje, defs.lembreteChegadaDias)),
          ),
        ),
      "chegada",
    );
    // Agradecimento: N dias depois da saída (só na semana seguinte, para não escrever a estadias antigas).
    await avisar(
      await bd
        .select({ id: reservas.id })
        .from(reservas)
        .where(
          and(
            eq(reservas.estado, "concluida"),
            inArray(reservas.origem, ["site", "manual"]),
            lte(reservas.saida, somarDias(hoje, -defs.agradecimentoDias)),
            gte(reservas.saida, somarDias(hoje, -7)),
          ),
        ),
      "agradecimento",
    );

    // SIBA: aviso ao proprietário no dia de entrada (uma vez) e eliminação dos dados que já não são precisos.
    lembretes += await avisarSiba(bd, agora);
    const checkinsApagados = await apagarCheckinsVencidos(bd, agora);
    // Contactos e nomes de estadias antigas (prazos de conservação nas Definições).
    const conservacao = await aplicarConservacao(bd, agora);

    const emails = await enviarPendentes(bd, transporte ? { transporte } : {});
    return { ocupado: false, expiradas: true, airbnb, concluidas, canceladasAuto, lembretes, checkinsApagados, conservacao, emails } as const;
  });
}
