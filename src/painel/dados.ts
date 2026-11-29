import { and, asc, desc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import {
  bloqueios,
  checkins,
  definicoes,
  emails,
  eventosAirbnb,
  historico,
  hospedes,
  ocupacoes,
  pagamentos,
  reservas,
  sincronizacoes,
} from "@/db/schema";
import { diaEmLisboa, mesSeguinte, noites, somarDias, type Dia, type Mes } from "@/lib/datas";
import { airbnbAtrasado, type Bd } from "@/motor/bd";

const pad = (n: number) => String(n).padStart(2, "0");
export const inicioDoMes = (m: Mes): Dia => `${m.ano}-${pad(m.mes)}-01`;

/**
 * Noites e receita de um mês: cada reserva conta pelas noites que caem nesse mês, e a receita
 * reparte-se em proporção (decidido na fase 4). Cêntimos inteiros, arredondados por reserva.
 */
export function noitesEReceitaDoMes(
  lista: { entrada: Dia; saida: Dia; totalCent: number | null }[],
  mes: Mes,
): { noites: number; receitaCent: number; semValor: number } {
  const inicio = inicioDoMes(mes);
  const fim = inicioDoMes(mesSeguinte(mes));
  let total = 0;
  let receita = 0;
  let semValor = 0;
  for (const r of lista) {
    const todas = noites(r.entrada, r.saida).length;
    const noMes = noites(r.entrada > inicio ? r.entrada : inicio, r.saida < fim ? r.saida : fim).length;
    if (noMes <= 0) continue;
    total += noMes;
    if (r.totalCent === null) semValor++;
    else receita += Math.round((r.totalCent * noMes) / todas);
  }
  return { noites: total, receitaCent: receita, semValor };
}

export type ItemAgenda = { dia: Dia; tipo: "entrada" | "saida" | "limpeza"; codigo: string; reservaId: string; origem: string };

export async function resumoHoje(bd: Bd, hoje: Dia, agora: Date) {
  const [defs] = await bd.select().from(definicoes).where(eq(definicoes.id, 1));
  const comHospede = {
    id: reservas.id,
    codigo: reservas.codigo,
    entrada: reservas.entrada,
    saida: reservas.saida,
    hospedes: reservas.hospedes,
    totalCent: reservas.totalCent,
    prazo: reservas.prazo,
    origem: reservas.origem,
    nome: hospedes.nome,
  };
  const pedidos = await bd
    .select(comHospede)
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(eq(reservas.estado, "pendente"))
    .orderBy(asc(reservas.prazo));
  const atrasados = await bd
    .select(comHospede)
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(and(eq(reservas.estado, "confirmada"), eq(reservas.estadoPagamento, "por_pagar"), lt(reservas.prazo, agora)))
    .orderBy(asc(reservas.prazo));

  const limite = somarDias(hoje, 30);
  const proximas = await bd
    .select(comHospede)
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(
      and(
        inArray(reservas.estado, ["pendente", "confirmada"]),
        gte(reservas.saida, hoje),
        lte(reservas.entrada, limite),
      ),
    );
  const agenda: ItemAgenda[] = [];
  for (const r of proximas) {
    if (r.entrada >= hoje) agenda.push({ dia: r.entrada, tipo: "entrada", codigo: r.codigo, reservaId: r.id, origem: r.origem });
    if (r.saida <= limite) {
      agenda.push({ dia: r.saida, tipo: "saida", codigo: r.codigo, reservaId: r.id, origem: r.origem });
      agenda.push({ dia: r.saida, tipo: "limpeza", codigo: r.codigo, reservaId: r.id, origem: r.origem });
    }
  }
  agenda.sort((a, b) => a.dia.localeCompare(b.dia));

  const mes = { ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) };
  const doMes = await bd
    .select({ entrada: reservas.entrada, saida: reservas.saida, totalCent: reservas.totalCent })
    .from(reservas)
    .where(
      and(
        inArray(reservas.estado, ["confirmada", "concluida"]),
        lt(reservas.entrada, inicioDoMes(mesSeguinte(mes))),
        sql`${reservas.saida} > ${inicioDoMes(mes)}`,
      ),
    );

  return {
    pedidos,
    atrasados,
    airbnbPorActualizar: defs?.airbnbPorActualizar ?? false,
    agenda: agenda.slice(0, 8),
    mes,
    estatisticas: noitesEReceitaDoMes(doMes, mes),
  };
}

/** Estado do Airbnb para o painel: conflitos, reservas por completar e as últimas leituras. */
export async function resumoAirbnb(bd: Bd, agora: Date, ultimas = 10) {
  const [defs] = await bd.select().from(definicoes).where(eq(definicoes.id, 1));
  const conflitos = await bd
    .select({ id: eventosAirbnb.id, periodo: eventosAirbnb.periodo, tipo: eventosAirbnb.tipo })
    .from(eventosAirbnb)
    .where(eq(eventosAirbnb.estado, "conflito"))
    .orderBy(asc(sql`lower(${eventosAirbnb.periodo})`));
  // Com quem chocam (reservas e bloqueios nossos, activos).
  const comConflito = await Promise.all(
    conflitos.map(async (c) => {
      const choques = await bd
        .select({ reservaId: ocupacoes.reservaId, codigo: reservas.codigo, tipo: ocupacoes.tipo, periodo: ocupacoes.periodo })
        .from(ocupacoes)
        .leftJoin(reservas, eq(reservas.id, ocupacoes.reservaId))
        .where(
          and(
            eq(ocupacoes.activa, true),
            ne(ocupacoes.tipo, "airbnb"),
            sql`${ocupacoes.periodo} && daterange(${c.periodo.inicio}::date, ${c.periodo.fim}::date)`,
          ),
        );
      return { ...c, choques };
    }),
  );
  const porCompletar = await bd
    .select({ id: eventosAirbnb.id, periodo: eventosAirbnb.periodo })
    .from(eventosAirbnb)
    .where(
      and(
        eq(eventosAirbnb.tipo, "reserva"),
        eq(eventosAirbnb.estado, "activo"),
        eq(eventosAirbnb.marcadoBloqueio, false),
        sql`${eventosAirbnb.reservaId} is null`,
        sql`upper(${eventosAirbnb.periodo}) >= ${diaEmLisboa(agora)}::date`,
      ),
    )
    .orderBy(asc(sql`lower(${eventosAirbnb.periodo})`));
  const leituras = await bd.select().from(sincronizacoes).orderBy(desc(sincronizacoes.id)).limit(ultimas);
  const ultimaFalha = leituras.find((l) => l.sucesso === false) ?? null;
  return {
    ligado: !!defs?.airbnbIcalUrl,
    lidoEm: defs?.airbnbLidoEm ?? null,
    atrasado: defs ? airbnbAtrasado(defs, agora) : false,
    conflitos: comConflito,
    porCompletar,
    leituras,
    // Só interessa se a última leitura falhou (uma falha antiga já foi resolvida por leituras seguintes).
    falhaRecente: leituras[0]?.sucesso === false ? ultimaFalha : null,
  };
}

export async function eventoAirbnb(bd: Bd, id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [e] = await bd.select().from(eventosAirbnb).where(eq(eventosAirbnb.id, id));
  return e ?? null;
}

export type DiaCalendario = {
  tipo: "directa" | "pendente" | "airbnb" | "bloqueio";
  reservaId: string | null;
  bloqueioId: number | null;
  codigo: string | null;
};

/** Ocupações activas que tocam o mês, noite a noite, e os dias de limpeza (saídas). */
export async function calendarioMes(bd: Bd, mes: Mes) {
  const inicio = inicioDoMes(mes);
  const fim = inicioDoMes(mesSeguinte(mes));
  const linhas = await bd
    .select({
      periodo: ocupacoes.periodo,
      tipo: ocupacoes.tipo,
      reservaId: ocupacoes.reservaId,
      bloqueioId: ocupacoes.bloqueioId,
      estado: reservas.estado,
      codigo: reservas.codigo,
    })
    .from(ocupacoes)
    .leftJoin(reservas, eq(reservas.id, ocupacoes.reservaId))
    .where(and(eq(ocupacoes.activa, true), sql`${ocupacoes.periodo} && daterange(${inicio}::date, ${fim}::date)`));

  const dias: Record<Dia, DiaCalendario> = {};
  const limpezas: Dia[] = [];
  for (const l of linhas) {
    const tipo =
      l.tipo === "bloqueio" ? "bloqueio" : l.tipo === "airbnb" ? "airbnb" : l.estado === "pendente" ? "pendente" : "directa";
    for (const n of noites(l.periodo.inicio, l.periodo.fim)) {
      if (n >= inicio && n < fim) dias[n] = { tipo, reservaId: l.reservaId, bloqueioId: l.bloqueioId, codigo: l.codigo };
    }
    if (l.tipo !== "bloqueio" && l.periodo.fim >= inicio && l.periodo.fim < fim) limpezas.push(l.periodo.fim);
  }
  const [defs] = await bd.select({ base: definicoes.precoBaseCent }).from(definicoes).where(eq(definicoes.id, 1));
  return { dias, limpezas, temPrecos: defs?.base != null };
}

export const FILTROS = ["todas", "pendentes", "por_pagar", "confirmadas", "airbnb", "terminadas"] as const;
export type Filtro = (typeof FILTROS)[number];

export async function listaReservas(bd: Bd, filtro: Filtro, hoje: Dia) {
  const condicao = {
    todas: undefined,
    pendentes: eq(reservas.estado, "pendente"),
    por_pagar: and(eq(reservas.estado, "confirmada"), eq(reservas.estadoPagamento, "por_pagar")),
    confirmadas: and(eq(reservas.estado, "confirmada"), gte(reservas.saida, hoje)),
    airbnb: eq(reservas.origem, "airbnb"),
    terminadas: inArray(reservas.estado, ["concluida", "recusada", "expirada", "cancelada"]),
  }[filtro];
  return bd
    .select({
      id: reservas.id,
      codigo: reservas.codigo,
      entrada: reservas.entrada,
      saida: reservas.saida,
      hospedes: reservas.hospedes,
      estado: reservas.estado,
      estadoPagamento: reservas.estadoPagamento,
      origem: reservas.origem,
      totalCent: reservas.totalCent,
      nome: hospedes.nome,
    })
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(condicao)
    .orderBy(filtro === "terminadas" ? desc(reservas.entrada) : asc(reservas.entrada))
    .limit(200);
}

export async function fichaReserva(bd: Bd, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [r] = await bd
    .select({ reserva: reservas, hospede: hospedes })
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(eq(reservas.id, id));
  if (!r) return null;
  const [listaPagamentos, listaHistorico, listaEmails, [checkin]] = await Promise.all([
    bd.select().from(pagamentos).where(eq(pagamentos.reservaId, id)).orderBy(asc(pagamentos.recebidoEm)),
    bd.select().from(historico).where(eq(historico.reservaId, id)).orderBy(asc(historico.id)),
    bd.select().from(emails).where(eq(emails.reservaId, id)).orderBy(asc(emails.id)),
    // Sem os dados (cifrados): só o estado. Os dados vêem-se na página própria, que regista a consulta.
    bd
      .select({
        estrangeiros: checkins.estrangeiros,
        portugueses: checkins.portugueses,
        preenchidoEm: checkins.preenchidoEm,
        entradaComunicadaEm: checkins.entradaComunicadaEm,
        saidaComunicadaEm: checkins.saidaComunicadaEm,
        apagadoEm: checkins.apagadoEm,
      })
      .from(checkins)
      .where(eq(checkins.reservaId, id)),
  ]);
  return { ...r, pagamentos: listaPagamentos, historico: listaHistorico, emails: listaEmails, checkin: checkin ?? null };
}

export async function listaBloqueios(bd: Bd, desde: Dia) {
  return bd.select().from(bloqueios).where(gte(bloqueios.saida, desde)).orderBy(asc(bloqueios.entrada));
}
