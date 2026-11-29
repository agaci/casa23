import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { definicoes, eventosAirbnb, historico, ocupacoes, reservas, sincronizacoes } from "@/db/schema";
import { enfileirarEmails } from "@/emails/fila";
import { noites, somarDias, type Dia } from "@/lib/datas";
import { bloquearCalendario, codigoErroPg, lerDefinicoes, PG_SOBREPOSICAO, type Bd, type Tx } from "@/motor/bd";
import { lerIcal, type EventoLido } from "./ical";

// Sincronização com o Airbnb (importar). Regras (docs/02, secção 6):
// - leitura falhada ou inválida nunca apaga eventos nem liberta datas;
// - evento removido no Airbnb (numa leitura válida) liberta as datas;
// - bloqueio inteiramente coberto pelas nossas ocupações = eco do nosso próprio calendário (não é conflito);
// - evento que choca com uma ocupação nossa fica guardado como conflito, sem ocupar as datas, e é assinalado.

export type ResultadoSincronizacao =
  | { ok: true; eventos: number; novos: number; removidos: number; conflitos: number; ecos: number }
  | { ok: false; erro: string };

const LIMITE_BYTES = 2 * 1024 * 1024;

/** Obtém o calendário do Airbnb (20 s no máximo, 2 MB no máximo). */
export async function obterIcal(url: string, tempoMaxMs = 20_000): Promise<string> {
  const resposta = await fetch(url, {
    signal: AbortSignal.timeout(tempoMaxMs),
    headers: { "user-agent": "Casa23-calendario/1.0", accept: "text/calendar" },
    redirect: "follow",
  });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  const texto = await resposta.text();
  if (texto.length > LIMITE_BYTES) throw new Error("calendário demasiado grande");
  return texto;
}

export async function sincronizarAirbnb(
  bd: Bd,
  { agora = new Date(), obter = obterIcal }: { agora?: Date; obter?: (url: string) => Promise<string> } = {},
): Promise<ResultadoSincronizacao> {
  const defs = await lerDefinicoes(bd);
  if (!defs.airbnbIcalUrl) return { ok: false, erro: "sem ligação do Airbnb" };

  const [registo] = await bd.insert(sincronizacoes).values({ inicio: agora }).returning({ id: sincronizacoes.id });
  const falhar = async (erro: string): Promise<ResultadoSincronizacao> => {
    await bd.update(sincronizacoes).set({ fim: new Date(), sucesso: false, erro }).where(eq(sincronizacoes.id, registo!.id));
    return { ok: false, erro };
  };

  let texto: string;
  try {
    texto = await obter(defs.airbnbIcalUrl);
  } catch (e) {
    // Só o motivo curto (o endereço tem um segredo e não vai para o registo).
    return falhar(e instanceof Error ? e.message.split("\n")[0]!.slice(0, 120) : "falha a obter o calendário");
  }
  const leitura = lerIcal(texto);
  if (!leitura.ok) return falhar(leitura.erro);

  const contagem = await bd.transaction((tx) => aplicar(tx, leitura.eventos, agora));
  await bd
    .update(sincronizacoes)
    .set({ fim: new Date(), sucesso: true, eventos: leitura.eventos.length, novos: contagem.novos, removidos: contagem.removidos, conflitos: contagem.conflitos })
    .where(eq(sincronizacoes.id, registo!.id));
  return { ok: true, eventos: leitura.eventos.length, ...contagem };
}

async function aplicar(tx: Tx, lidos: EventoLido[], agora: Date) {
  await bloquearCalendario(tx);
  const conta = { novos: 0, removidos: 0, conflitos: 0, ecos: 0 };

  const existentes = new Map((await tx.select().from(eventosAirbnb)).map((e) => [e.uid, e]));
  // Noites ocupadas por nós (reservas e bloqueios activos): para reconhecer ecos.
  const nossas = await tx
    .select({ periodo: ocupacoes.periodo, reservaId: ocupacoes.reservaId })
    .from(ocupacoes)
    .where(and(eq(ocupacoes.activa, true), ne(ocupacoes.tipo, "airbnb")));
  const noitesNossas = new Set(nossas.flatMap((o) => noites(o.periodo.inicio, o.periodo.fim)));
  // As ocupações do Airbnb são derivadas da leitura: refazem-se todas (na mesma transacção, por isso nunca
  // há um momento com as datas livres). Assim um evento que encolhe e outro que cresce não chocam entre si.
  await tx.delete(ocupacoes).where(eq(ocupacoes.tipo, "airbnb"));

  const vistos = new Set<string>();
  for (const l of lidos) {
    vistos.add(l.uid);
    const periodo = { inicio: l.inicio, fim: l.fim };
    let evento = existentes.get(l.uid);
    if (!evento) {
      [evento] = await tx.insert(eventosAirbnb).values({ uid: l.uid, periodo, tipo: l.tipo, vistoPrimeiro: agora, vistoUltimo: agora }).returning();
      conta.novos++;
    } else {
      await tx.update(eventosAirbnb).set({ periodo, tipo: l.tipo, vistoUltimo: agora }).where(eq(eventosAirbnb.id, evento.id));
      // Reserva completada à mão: acompanha as datas que o Airbnb indica.
      if (evento.reservaId && (evento.periodo.inicio !== l.inicio || evento.periodo.fim !== l.fim)) {
        await tx
          .update(reservas)
          .set({ entrada: l.inicio, saida: l.fim, actualizadaEm: agora })
          .where(and(eq(reservas.id, evento.reservaId), inArray(reservas.estado, ["confirmada", "pendente"])));
      }
    }
    const eventoId = evento!.id;

    // Ocupam-se sempre as noites do evento que não são nossas.
    // - Bloqueio do Airbnb nas nossas noites: é o nosso calendário exportado, lido de volta (eco). O Airbnb junta
    //   bloqueios vizinhos, por isso um bloqueio pode cobrir só parte das nossas noites: não é conflito.
    // - Reserva do Airbnb nas nossas noites: conflito (duas reservas nas mesmas datas). As restantes noites
    //   ficam ocupadas na mesma, para não se juntar uma terceira reserva.
    const todas = noites(l.inicio, l.fim);
    const livres = todas.filter((n) => !noitesNossas.has(n));
    const aOcupar = segmentos(livres);
    let estado: "activo" | "eco" | "conflito" = l.tipo === "reserva" && livres.length < todas.length ? "conflito" : aOcupar.length ? "activo" : "eco";
    if (aOcupar.length) {
      try {
        await tx.transaction(async (sp) => {
          await sp
            .insert(ocupacoes)
            .values(aOcupar.map((p) => ({ periodo: p, tipo: "airbnb" as const, eventoAirbnbId: eventoId, reservaId: evento!.reservaId })));
        });
      } catch (e) {
        // Só acontece se dois eventos do próprio Airbnb se sobrepuserem.
        if (codigoErroPg(e) !== PG_SOBREPOSICAO) throw e;
        estado = "conflito";
      }
    }
    await tx.update(eventosAirbnb).set({ estado }).where(eq(eventosAirbnb.id, eventoId));
    if (estado === "eco") conta.ecos++;
    if (estado === "conflito") {
      conta.conflitos++;
      // Avisar o proprietário (uma vez por reserva directa em conflito).
      const emConflito = await tx
        .select({ reservaId: ocupacoes.reservaId })
        .from(ocupacoes)
        .where(
          and(
            eq(ocupacoes.activa, true),
            eq(ocupacoes.tipo, "reserva"),
            sql`${ocupacoes.periodo} && daterange(${l.inicio}::date, ${l.fim}::date)`,
          ),
        );
      for (const c of emConflito) if (c.reservaId) await enfileirarEmails(tx, c.reservaId, ["prop_conflito"]);
    }
  }

  // Eventos que desapareceram numa leitura válida: libertar as datas.
  for (const e of existentes.values()) {
    if (vistos.has(e.uid) || e.estado === "removido") continue;
    await tx.update(eventosAirbnb).set({ estado: "removido" }).where(eq(eventosAirbnb.id, e.id));
    await tx.update(ocupacoes).set({ activa: false }).where(eq(ocupacoes.eventoAirbnbId, e.id));
    if (e.reservaId) {
      const canceladas = await tx
        .update(reservas)
        .set({ estado: "cancelada", actualizadaEm: agora })
        .where(and(eq(reservas.id, e.reservaId), inArray(reservas.estado, ["confirmada", "pendente"])))
        .returning({ id: reservas.id });
      for (const c of canceladas) {
        await tx.insert(historico).values({ reservaId: c.id, quando: agora, evento: "cancelada", detalhe: { motivo: "removida no Airbnb" } });
      }
    }
    conta.removidos++;
  }

  await tx.update(definicoes).set({ airbnbLidoEm: agora }).where(eq(definicoes.id, 1));
  return conta;
}

/** Noites (ordenadas) → períodos [início, fim) de noites seguidas. */
export function segmentos(lista: Dia[]): { inicio: Dia; fim: Dia }[] {
  const res: { inicio: Dia; fim: Dia }[] = [];
  for (const n of lista) {
    const ultimo = res.at(-1);
    if (ultimo && ultimo.fim === n) ultimo.fim = somarDias(n, 1);
    else res.push({ inicio: n, fim: somarDias(n, 1) });
  }
  return res;
}
