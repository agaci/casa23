import { randomUUID } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { bloqueios, emails, historico, hospedes, ocupacoes, pagamentos, reservas, type CondicoesGravadas } from "@/db/schema";
import { enfileirarEmails, type TipoEmail } from "@/emails/fila";
import { diaEmLisboa, type Dia } from "@/lib/datas";
import {
  bloquearCalendario,
  codigoErroPg,
  marcarAirbnbPorActualizar,
  modalidadeEfectiva,
  lerDefinicoes,
  lerTarifario,
  libertarExpiradas,
  PG_DUPLICADO,
  PG_SOBREPOSICAO,
  type Bd,
} from "./bd";
import { estadoInicial, ocupacaoActiva, podeTransitar, type EstadoReserva } from "./estados";
import { reembolsoTotalAte, somarMinutos } from "./prazos";
import { calcularOrcamento } from "./precos";
import { validarEstadia, type ErroEstadia } from "./regras";
import { hashToken, tokenDaReserva } from "./token";

// Operações sobre reservas. Cada uma corre numa só transacção: reserva e ocupação são gravadas juntas,
// e a restrição de exclusão da base de dados decide quem fica com as datas quando há pedidos ao mesmo tempo.

export type PedidoReserva = {
  entrada: Dia;
  saida: Dia;
  hospedes: number;
  hospede: { nome: string; email?: string | null; telemovel?: string | null; pais?: string | null };
  idioma: "pt" | "en" | "es";
  mensagem?: string | null;
  /** site: regras e modalidade activa; manual: painel do proprietário (confirmada, até 6 pessoas). */
  origem: "site" | "manual";
  /** Gerada pelo formulário: o mesmo envio repetido não cria outra reserva. */
  chaveIdempotencia?: string | null;
  /** Só reservas manuais: preço acordado (substitui o calculado). */
  totalManualCent?: number | null;
  /** Só reservas manuais: já paga (meio de pagamento). */
  pagaManual?: { meio: string } | null;
  /** Só reservas manuais: enviar ao hóspede a confirmação (desligado por omissão). */
  notificarHospede?: boolean;
};

export type ReservaCriada = {
  id: string;
  codigo: string;
  estado: EstadoReserva;
  prazo: Date | null;
  totalCent: number | null;
};

export type ResultadoReserva =
  /** `repetida`: envio repetido (mesma chave), devolve a reserva já criada. */
  | { ok: true; reserva: ReservaCriada; token: string; repetida: boolean }
  | { ok: false; erro: ErroEstadia | "datas_ocupadas" };

class Recusa extends Error {
  constructor(readonly erro: ErroEstadia) {
    super(erro);
  }
}

export async function criarReserva(bd: Bd, pedido: PedidoReserva, agora = new Date()): Promise<ResultadoReserva> {
  if (pedido.chaveIdempotencia) {
    const existente = await reservaPorChave(bd, pedido.chaveIdempotencia);
    if (existente) return { ok: true, reserva: existente, token: tokenDaReserva(existente.id), repetida: true };
  }

  const id = randomUUID();
  const token = tokenDaReserva(id);
  try {
    const reserva = await bd.transaction(async (tx) => {
      await bloquearCalendario(tx);
      await libertarExpiradas(tx, agora);
      const defs = await lerDefinicoes(tx);
      const tarifario = await lerTarifario(tx, defs);

      const limites = {
        hoje: diaEmLisboa(agora),
        antecedenciaDias: defs.antecedenciaDias,
        horizonteMeses: defs.horizonteMeses,
      };
      const erros = validarEstadia(pedido, pedido.origem, limites, tarifario);
      if (erros.length) throw new Recusa(erros[0]!);

      const orcamento = calcularOrcamento(pedido.entrada, pedido.saida, tarifario);
      const totalCent = pedido.origem === "manual" ? (pedido.totalManualCent ?? orcamento?.totalCent ?? null) : orcamento!.totalCent;

      const modalidade = modalidadeEfectiva(defs, agora);
      const inicial = estadoInicial(pedido.origem, modalidade);
      const minutos = {
        resposta: defs.prazoRespostaMin,
        pagamento_online: defs.prazoPagamentoOnlineMin,
        pagamento: defs.prazoPagamentoMin,
      };
      const prazo = inicial.prazo ? somarMinutos(agora, minutos[inicial.prazo]) : null;
      const condicoes: CondicoesGravadas = {
        horaEntrada: defs.horaEntrada,
        horaSaida: defs.horaSaida,
        reembolsoTotalDias: defs.reembolsoTotalDias,
        reembolsoTotalAte: reembolsoTotalAte(pedido.entrada, defs.reembolsoTotalDias).toISOString(),
      };

      const [hospede] = await tx
        .insert(hospedes)
        .values({
          nome: pedido.hospede.nome,
          email: pedido.hospede.email ?? null,
          telemovel: pedido.hospede.telemovel ?? null,
          pais: pedido.hospede.pais ?? null,
        })
        .returning({ id: hospedes.id });

      const [criada] = await tx
        .insert(reservas)
        .values({
          id,
          tokenHash: hashToken(token),
          hospedeId: hospede!.id,
          entrada: pedido.entrada,
          saida: pedido.saida,
          hospedes: pedido.hospedes,
          estado: inicial.estado,
          modalidade: pedido.origem === "site" ? modalidade : null,
          origem: pedido.origem,
          idioma: pedido.idioma,
          prazo,
          totalCent,
          linhasPreco: pedido.origem === "site" ? orcamento!.linhas : (orcamento?.linhas ?? null),
          condicoes,
          mensagem: pedido.mensagem ?? null,
          chaveIdempotencia: pedido.chaveIdempotencia ?? null,
          criadaEm: agora,
          actualizadaEm: agora,
        })
        .returning({
          id: reservas.id,
          codigo: reservas.codigo,
          estado: reservas.estado,
          prazo: reservas.prazo,
          totalCent: reservas.totalCent,
        });

      // Se as datas estiverem ocupadas, este INSERT falha (23P01) e a transacção inteira é desfeita.
      await tx.insert(ocupacoes).values({
        periodo: { inicio: pedido.entrada, fim: pedido.saida },
        tipo: "reserva",
        reservaId: criada!.id,
      });
      await tx.insert(historico).values({
        reservaId: criada!.id,
        quando: agora,
        evento: "criada",
        detalhe: { origem: pedido.origem, estado: inicial.estado },
      });
      if (pedido.origem === "manual" && pedido.pagaManual) {
        await tx
          .insert(pagamentos)
          .values({ reservaId: criada!.id, valorCent: totalCent ?? 0, meio: pedido.pagaManual.meio, recebidoEm: agora });
        await tx.update(reservas).set({ estadoPagamento: "pago" }).where(eq(reservas.id, criada!.id));
      }
      // Reserva manual: o proprietário já sabe (aviso no Hoje); o hóspede só recebe email se for pedido.
      const avisos: TipoEmail[] =
        pedido.origem === "manual"
          ? pedido.notificarHospede
            ? [pedido.pagaManual ? "pagamento_recebido" : "reserva_confirmada"]
            : []
          : inicial.estado === "pendente"
            ? ["pedido_recebido", "prop_novo_pedido", "prop_actualizar_airbnb"]
            : ["reserva_confirmada", "prop_nova_reserva", "prop_actualizar_airbnb"];
      await enfileirarEmails(tx, criada!.id, avisos);
      await marcarAirbnbPorActualizar(tx);
      return criada!;
    });
    return { ok: true, reserva, token, repetida: false };
  } catch (e) {
    if (e instanceof Recusa) return { ok: false, erro: e.erro };
    const codigo = codigoErroPg(e);
    if (codigo === PG_SOBREPOSICAO) return { ok: false, erro: "datas_ocupadas" };
    if (codigo === PG_DUPLICADO && pedido.chaveIdempotencia) {
      // Dois envios iguais ao mesmo tempo: o outro já gravou.
      const existente = await reservaPorChave(bd, pedido.chaveIdempotencia);
      if (existente) return { ok: true, reserva: existente, token: tokenDaReserva(existente.id), repetida: true };
    }
    throw e;
  }
}

async function reservaPorChave(bd: Bd, chave: string): Promise<ReservaCriada | undefined> {
  const [r] = await bd
    .select({
      id: reservas.id,
      codigo: reservas.codigo,
      estado: reservas.estado,
      prazo: reservas.prazo,
      totalCent: reservas.totalCent,
    })
    .from(reservas)
    .where(eq(reservas.chaveIdempotencia, chave));
  return r;
}

export type ResultadoTransicao =
  | { ok: true }
  | { ok: false; erro: "nao_existe" | "transicao_invalida" | "datas_ocupadas" };

/**
 * Muda o estado de uma reserva, se a transição for permitida.
 * Recusada, expirada e cancelada libertam as datas. Ao aceitar um pedido (pendente → confirmada),
 * começa a correr o prazo de pagamento.
 */
export async function transitarReserva(
  bd: Bd,
  reservaId: string,
  para: EstadoReserva,
  agora = new Date(),
  detalhe: Record<string, unknown> = {},
): Promise<ResultadoTransicao> {
  return bd.transaction(async (tx) => {
    await bloquearCalendario(tx);
    const [r] = await tx
      .select({ estado: reservas.estado, estadoPagamento: reservas.estadoPagamento })
      .from(reservas)
      .where(eq(reservas.id, reservaId))
      .for("update");
    if (!r) return { ok: false, erro: "nao_existe" } as const;
    if (!podeTransitar(r.estado, para)) return { ok: false, erro: "transicao_invalida" } as const;

    let prazo: Date | null | undefined;
    if (para === "confirmada" && r.estado === "pendente" && r.estadoPagamento === "por_pagar") {
      prazo = somarMinutos(agora, (await lerDefinicoes(tx)).prazoPagamentoMin);
    } else if (!ocupacaoActiva(para) || para === "concluida") {
      prazo = null;
    }

    await tx
      .update(reservas)
      .set({ estado: para, actualizadaEm: agora, ...(prazo !== undefined ? { prazo } : {}) })
      .where(eq(reservas.id, reservaId));
    if (!ocupacaoActiva(para)) {
      // As datas de uma reserva do Airbnb são do Airbnb: só a sincronização as liberta (quando o evento desaparece).
      await tx
        .update(ocupacoes)
        .set({ activa: false })
        .where(and(eq(ocupacoes.reservaId, reservaId), ne(ocupacoes.tipo, "airbnb")));
      await marcarAirbnbPorActualizar(tx);
    }
    await tx.insert(historico).values({ reservaId, quando: agora, evento: para, detalhe: { de: r.estado, ...detalhe } });
    if (r.estado === "pendente" && para === "confirmada") await enfileirarEmails(tx, reservaId, ["pedido_aceite"]);
    if (para === "recusada") await enfileirarEmails(tx, reservaId, ["pedido_recusado"]);
    return { ok: true } as const;
  });
}

/** Bloqueio do proprietário. Falha com "datas_ocupadas" se tocar numa ocupação activa. */
export async function criarBloqueio(
  bd: Bd,
  { entrada, saida, motivo, exemplo = false }: { entrada: Dia; saida: Dia; motivo?: string | null; exemplo?: boolean },
): Promise<{ ok: true; id: number } | { ok: false; erro: "datas_ocupadas" | "saida_antes_entrada" }> {
  if (saida <= entrada) return { ok: false, erro: "saida_antes_entrada" };
  try {
    const id = await bd.transaction(async (tx) => {
      await bloquearCalendario(tx);
      const [b] = await tx
        .insert(bloqueios)
        .values({ entrada, saida, motivo: motivo ?? null, exemplo })
        .returning({ id: bloqueios.id });
      await tx.insert(ocupacoes).values({ periodo: { inicio: entrada, fim: saida }, tipo: "bloqueio", bloqueioId: b!.id });
      await marcarAirbnbPorActualizar(tx);
      return b!.id;
    });
    return { ok: true, id };
  } catch (e) {
    if (codigoErroPg(e) === PG_SOBREPOSICAO) return { ok: false, erro: "datas_ocupadas" };
    throw e;
  }
}

/**
 * Regista um pagamento recebido (v1: marcado à mão pelo proprietário). Com o total pago, a reserva fica
 * paga, o prazo de pagamento deixa de correr e o hóspede recebe o email com a ligação para a chegada.
 */
export async function registarPagamento(
  bd: Bd,
  reservaId: string,
  { meio, valorCent, referencia }: { meio: string; valorCent?: number; referencia?: string | null },
  agora = new Date(),
): Promise<{ ok: true } | { ok: false; erro: "nao_existe" | "estado_invalido" | "ja_paga" }> {
  return bd.transaction(async (tx) => {
    const [r] = await tx
      .select({ estado: reservas.estado, estadoPagamento: reservas.estadoPagamento, totalCent: reservas.totalCent })
      .from(reservas)
      .where(eq(reservas.id, reservaId))
      .for("update");
    if (!r) return { ok: false, erro: "nao_existe" } as const;
    if (r.estado !== "confirmada" && r.estado !== "concluida") return { ok: false, erro: "estado_invalido" } as const;
    if (r.estadoPagamento !== "por_pagar") return { ok: false, erro: "ja_paga" } as const;

    const valor = valorCent ?? r.totalCent ?? 0;
    await tx.insert(pagamentos).values({ reservaId, valorCent: valor, meio, referencia: referencia ?? null, recebidoEm: agora });
    await tx
      .update(reservas)
      .set({ estadoPagamento: "pago", prazo: null, actualizadaEm: agora })
      .where(eq(reservas.id, reservaId));
    await tx.insert(historico).values({ reservaId, quando: agora, evento: "pago", detalhe: { meio, valorCent: valor } });
    await enfileirarEmails(tx, reservaId, ["pagamento_recebido"]);
    return { ok: true } as const;
  });
}

/** Retira um bloqueio do proprietário (a ocupação vai com ele) e liberta as datas. */
export async function removerBloqueio(bd: Bd, bloqueioId: number): Promise<boolean> {
  return bd.transaction(async (tx) => {
    await bloquearCalendario(tx);
    const apagados = await tx.delete(bloqueios).where(eq(bloqueios.id, bloqueioId)).returning({ id: bloqueios.id });
    if (apagados.length) await marcarAirbnbPorActualizar(tx);
    return apagados.length > 0;
  });
}

/** Mais tempo para responder (pendente) ou para pagar (confirmada, por pagar): +horas a partir do prazo (ou de agora). */
export async function prolongarPrazo(
  bd: Bd,
  reservaId: string,
  horas = 24,
  agora = new Date(),
): Promise<{ ok: true; prazo: Date } | { ok: false; erro: "nao_existe" | "sem_prazo" }> {
  return bd.transaction(async (tx) => {
    const [r] = await tx
      .select({ estado: reservas.estado, estadoPagamento: reservas.estadoPagamento, prazo: reservas.prazo })
      .from(reservas)
      .where(eq(reservas.id, reservaId))
      .for("update");
    if (!r) return { ok: false, erro: "nao_existe" } as const;
    const comPrazo = r.estado === "pendente" || (r.estado === "confirmada" && r.estadoPagamento === "por_pagar");
    if (!comPrazo) return { ok: false, erro: "sem_prazo" } as const;
    const base = r.prazo && r.prazo > agora ? r.prazo : agora;
    const prazo = somarMinutos(base, horas * 60);
    await tx.update(reservas).set({ prazo, actualizadaEm: agora }).where(eq(reservas.id, reservaId));
    await tx
      .insert(historico)
      .values({ reservaId, quando: agora, evento: "prazo_prolongado", detalhe: { horas, prazo: prazo.toISOString() } });
    return { ok: true, prazo } as const;
  });
}

/** Regista um reembolso (valor positivo, em cêntimos). Tudo devolvido = reembolsado; parte = reembolso parcial. */
export async function registarReembolso(
  bd: Bd,
  reservaId: string,
  { valorCent, meio, referencia }: { valorCent: number; meio: string; referencia?: string | null },
  agora = new Date(),
): Promise<{ ok: true } | { ok: false; erro: "nao_existe" | "nada_pago" | "valor_invalido" }> {
  if (!Number.isInteger(valorCent) || valorCent <= 0) return { ok: false, erro: "valor_invalido" };
  return bd.transaction(async (tx) => {
    const [r] = await tx.select({ id: reservas.id }).from(reservas).where(eq(reservas.id, reservaId)).for("update");
    if (!r) return { ok: false, erro: "nao_existe" } as const;
    const lista = await tx.select({ valor: pagamentos.valorCent }).from(pagamentos).where(eq(pagamentos.reservaId, reservaId));
    const recebido = lista.filter((p) => p.valor > 0).reduce((s, p) => s + p.valor, 0);
    const devolvido = -lista.filter((p) => p.valor < 0).reduce((s, p) => s + p.valor, 0);
    if (recebido === 0) return { ok: false, erro: "nada_pago" } as const;
    if (devolvido + valorCent > recebido) return { ok: false, erro: "valor_invalido" } as const;
    await tx.insert(pagamentos).values({ reservaId, valorCent: -valorCent, meio, referencia: referencia ?? null, recebidoEm: agora });
    const estadoPagamento = devolvido + valorCent >= recebido ? "reembolsado" : "reembolso_parcial";
    await tx.update(reservas).set({ estadoPagamento, actualizadaEm: agora }).where(eq(reservas.id, reservaId));
    await tx.insert(historico).values({ reservaId, quando: agora, evento: "reembolso", detalhe: { valorCent, meio } });
    return { ok: true } as const;
  });
}

/** Volta a pôr na fila um email desta reserva (já enviado ou falhado). */
export async function reenviarEmail(bd: Bd, reservaId: string, tipo: TipoEmail, agora = new Date()): Promise<void> {
  const actualizados = await bd
    .update(emails)
    .set({ estado: "pendente", tentativas: 0, erro: null })
    .where(and(eq(emails.reservaId, reservaId), eq(emails.tipo, tipo)))
    .returning({ id: emails.id });
  if (!actualizados.length) await enfileirarEmails(bd, reservaId, [tipo]);
  await bd.insert(historico).values({ reservaId, quando: agora, evento: "email_reenviado", detalhe: { tipo } });
}

/** Notas internas e número da factura (emitida em software certificado ou no Portal das Finanças). */
export async function guardarNotas(
  bd: Bd,
  reservaId: string,
  { notas, numeroFactura }: { notas: string | null; numeroFactura: string | null },
  agora = new Date(),
): Promise<void> {
  await bd.update(reservas).set({ notas, numeroFactura, actualizadaEm: agora }).where(eq(reservas.id, reservaId));
}
