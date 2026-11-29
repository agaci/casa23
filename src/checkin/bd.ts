import "server-only";
import { and, eq, gte, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { checkins, definicoes, historico, reservas } from "@/db/schema";
import { enfileirarEmails } from "@/emails/fila";
import { cifrar, decifrar } from "@/lib/cifra";
import { diaEmLisboa, somarDias, type Dia } from "@/lib/datas";
import { somarDiasUteis } from "@/lib/feriados";
import { lerDefinicoes, type Bd } from "@/motor/bd";
import { ficheiroDat, type HospedeGuardado, type MovimentoSiba } from "./dados";

// Check-in online e boletins do SIBA (fase 6). Regras:
// - o hóspede preenche depois de a reserva estar confirmada e paga, e pode corrigir até o proprietário
//   comunicar a entrada ao SIBA;
// - os dados ficam cifrados; ler no painel fica registado no histórico (sem os dados);
// - comunicar a entrada só a partir do dia de entrada (o SIBA não aceita registos antes de o hóspede entrar);
// - prazo: três dias úteis; os dados apagam-se N dias depois de comunicada a saída (ou se a reserva cair).

const PRAZO_DIAS_UTEIS = 3;
const contexto = (reservaId: string) => `checkin:${reservaId}`;

export type ErroCheckin = "nao_disponivel" | "fechado" | "numero_hospedes";

export async function guardarCheckin(
  bd: Bd,
  reservaId: string,
  hospedes: HospedeGuardado[],
  agora = new Date(),
): Promise<{ ok: true } | { ok: false; erro: ErroCheckin }> {
  return bd.transaction(async (tx) => {
    const [r] = await tx
      .select({ estado: reservas.estado, pagamento: reservas.estadoPagamento, hospedes: reservas.hospedes })
      .from(reservas)
      .where(eq(reservas.id, reservaId))
      .for("update");
    if (!r || r.estado !== "confirmada" || r.pagamento !== "pago") return { ok: false, erro: "nao_disponivel" } as const;
    if (hospedes.length !== r.hospedes) return { ok: false, erro: "numero_hospedes" } as const;
    const [existente] = await tx.select().from(checkins).where(eq(checkins.reservaId, reservaId));
    if (existente?.entradaComunicadaEm || existente?.apagadoEm) return { ok: false, erro: "fechado" } as const;

    const estrangeiros = hospedes.filter((h) => !h.portugues).length;
    const valores = {
      // Só portugueses: não há dados pessoais a guardar.
      dados: estrangeiros ? cifrar(JSON.stringify(hospedes), contexto(reservaId)) : null,
      estrangeiros,
      portugueses: hospedes.length - estrangeiros,
      preenchidoEm: agora,
    };
    await tx.insert(checkins).values({ reservaId, ...valores }).onConflictDoUpdate({ target: checkins.reservaId, set: valores });
    await tx.insert(historico).values({
      reservaId,
      quando: agora,
      evento: existente ? "checkin_corrigido" : "checkin",
      detalhe: { estrangeiros, portugueses: valores.portugueses },
    });
    return { ok: true } as const;
  });
}

export type EstadoCheckin = { feito: boolean; fechado: boolean; estrangeiros: number; portugueses: number };

/** O que a página do hóspede mostra (sem os dados). */
export async function estadoCheckin(bd: Bd, reservaId: string): Promise<EstadoCheckin> {
  const [c] = await bd.select().from(checkins).where(eq(checkins.reservaId, reservaId));
  return {
    feito: !!c,
    fechado: !!(c?.entradaComunicadaEm || c?.apagadoEm),
    estrangeiros: c?.estrangeiros ?? 0,
    portugueses: c?.portugueses ?? 0,
  };
}

/** Para o painel: decifra e regista a consulta no histórico (sem dados pessoais). */
export async function lerCheckin(bd: Bd, reservaId: string, agora = new Date()) {
  const [c] = await bd.select().from(checkins).where(eq(checkins.reservaId, reservaId));
  if (!c) return null;
  const hospedes = c.dados ? (JSON.parse(decifrar(c.dados, contexto(reservaId))) as HospedeGuardado[]) : null;
  if (hospedes) await bd.insert(historico).values({ reservaId, quando: agora, evento: "checkin_consultado", detalhe: {} });
  return { ...c, hospedes };
}

export async function marcarComunicado(
  bd: Bd,
  reservaId: string,
  qual: "entrada" | "saida",
  agora = new Date(),
): Promise<{ ok: true } | { ok: false; erro: "sem_checkin" | "antes_do_dia" | "falta_entrada" | "apagado" }> {
  return bd.transaction(async (tx) => {
    const [l] = await tx
      .select({ c: checkins, entrada: reservas.entrada, saida: reservas.saida })
      .from(checkins)
      .innerJoin(reservas, eq(reservas.id, checkins.reservaId))
      .where(eq(checkins.reservaId, reservaId))
      .for("update");
    if (!l) return { ok: false, erro: "sem_checkin" } as const;
    if (l.c.apagadoEm) return { ok: false, erro: "apagado" } as const;
    const hoje = diaEmLisboa(agora);
    if (qual === "entrada") {
      if (l.entrada > hoje) return { ok: false, erro: "antes_do_dia" } as const;
      await tx.update(checkins).set({ entradaComunicadaEm: agora }).where(eq(checkins.reservaId, reservaId));
    } else {
      if (!l.c.entradaComunicadaEm) return { ok: false, erro: "falta_entrada" } as const;
      if (l.saida > hoje) return { ok: false, erro: "antes_do_dia" } as const;
      await tx.update(checkins).set({ saidaComunicadaEm: agora }).where(eq(checkins.reservaId, reservaId));
    }
    await tx.insert(historico).values({ reservaId, quando: agora, evento: `siba_${qual}`, detalhe: {} });
    return { ok: true } as const;
  });
}

/** Ficheiro .DAT com os boletins desta reserva (entrada; e saída, se já foi o dia). Incrementa o n.º de série. */
export async function gerarDat(
  bd: Bd,
  reservaId: string,
  agora = new Date(),
): Promise<{ ok: true; nome: string; conteudo: Buffer } | { ok: false; erro: "sem_unidade" | "sem_boletins" | "antes_do_dia" }> {
  const defs = await lerDefinicoes(bd);
  if (!defs.sibaUnidade) return { ok: false, erro: "sem_unidade" };
  const [r] = await bd.select({ entrada: reservas.entrada, saida: reservas.saida }).from(reservas).where(eq(reservas.id, reservaId));
  const c = await lerCheckin(bd, reservaId, agora);
  if (!r || !c?.hospedes) return { ok: false, erro: "sem_boletins" };
  const hoje = diaEmLisboa(agora);
  if (r.entrada > hoje) return { ok: false, erro: "antes_do_dia" };
  const movimentos: MovimentoSiba[] = c.hospedes
    .filter((h) => !h.portugues)
    .map((h) => ({ boletim: h as Extract<HospedeGuardado, { portugues: false }>, entrada: r.entrada, saida: r.saida <= hoje ? r.saida : null }));
  if (!movimentos.length) return { ok: false, erro: "sem_boletins" };
  const [{ numero }] = (await bd
    .update(definicoes)
    .set({ sibaNumeroFicheiro: sql`${definicoes.sibaNumeroFicheiro} + 1` })
    .where(eq(definicoes.id, 1))
    .returning({ numero: definicoes.sibaNumeroFicheiro })) as [{ numero: number }];
  await bd.insert(historico).values({ reservaId, quando: agora, evento: "siba_ficheiro", detalhe: { numero } });
  return { ok: true, ...ficheiroDat(defs.sibaUnidade, movimentos, numero, hoje) };
}

export type PendenteSiba = {
  reservaId: string;
  codigo: string;
  tipo: "sem_checkin" | "entrada" | "saida";
  /** Último dia do prazo (três dias úteis). */
  prazo: Dia;
  entrada: Dia;
  saida: Dia;
};

/** O que falta comunicar ao SIBA (para Hoje). */
export async function pendentesSiba(bd: Bd, agora = new Date()): Promise<PendenteSiba[]> {
  const hoje = diaEmLisboa(agora);
  const defs = await lerDefinicoes(bd);
  const linhas = await bd
    .select({ r: reservas, c: checkins })
    .from(reservas)
    .leftJoin(checkins, eq(checkins.reservaId, reservas.id))
    .where(
      and(
        inArray(reservas.estado, ["confirmada", "concluida"]),
        lte(reservas.entrada, hoje),
        // Estadias que terminaram há mais de 30 dias já não aparecem.
        gte(reservas.saida, somarDias(hoje, -30)),
      ),
    );
  const prazo = (d: Dia) => somarDiasUteis(d, PRAZO_DIAS_UTEIS, defs.feriadoMunicipal);
  const lista: PendenteSiba[] = [];
  for (const { r, c } of linhas) {
    const base = { reservaId: r.id, codigo: r.codigo, entrada: r.entrada, saida: r.saida };
    if (!c) {
      if (r.saida >= hoje) lista.push({ ...base, tipo: "sem_checkin", prazo: prazo(r.entrada) });
    } else if (c.estrangeiros > 0 && !c.apagadoEm) {
      if (!c.entradaComunicadaEm) lista.push({ ...base, tipo: "entrada", prazo: prazo(r.entrada) });
      else if (!c.saidaComunicadaEm && r.saida <= hoje) lista.push({ ...base, tipo: "saida", prazo: prazo(r.saida) });
    }
  }
  return lista.sort((a, b) => a.prazo.localeCompare(b.prazo));
}

/** Tarefa: avisar o proprietário (uma vez) quando chega o dia de entrada de hóspedes estrangeiros por comunicar. */
export async function avisarSiba(bd: Bd, agora = new Date()): Promise<number> {
  let n = 0;
  for (const p of await pendentesSiba(bd, agora)) {
    if (p.tipo === "entrada" || p.tipo === "sem_checkin") {
      await enfileirarEmails(bd, p.reservaId, ["prop_siba"]);
      n++;
    }
  }
  return n;
}

/**
 * Tarefa: apagar os dados do check-in que já não são precisos. Fica a linha (contagens e datas de
 * comunicação), sem os dados. Devolve quantos foram apagados.
 */
export async function apagarCheckinsVencidos(bd: Bd, agora = new Date()): Promise<number> {
  const defs = await lerDefinicoes(bd);
  const hoje = diaEmLisboa(agora);
  const limiteComunicada = new Date(agora.getTime() - defs.sibaApagarDias * 86_400_000);
  const candidatos = await bd
    .select({ reservaId: checkins.reservaId })
    .from(checkins)
    .innerJoin(reservas, eq(reservas.id, checkins.reservaId))
    .where(
      and(
        isNull(checkins.apagadoEm),
        sql`(
          ${inArray(reservas.estado, ["cancelada", "recusada", "expirada"])}
          or (${isNotNull(checkins.saidaComunicadaEm)} and ${checkins.saidaComunicadaEm} <= ${limiteComunicada})
          or ${reservas.saida} <= ${somarDias(hoje, -defs.sibaApagarSemComunicarDias)}::date
        )`,
      ),
    );
  for (const { reservaId } of candidatos) {
    await bd.update(checkins).set({ dados: null, apagadoEm: agora }).where(eq(checkins.reservaId, reservaId));
    await bd.insert(historico).values({ reservaId, quando: agora, evento: "checkin_apagado", detalhe: {} });
  }
  return candidatos.length;
}
