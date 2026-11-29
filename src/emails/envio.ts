import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq, lt, sql } from "drizzle-orm";
import { Resend } from "resend";
import { checkins, definicoes, emails, hospedes, reservas } from "@/db/schema";
import { caminhoReserva } from "@/i18n/caminhos";
import type { Bd, Executor } from "@/motor/bd";
import { tokenDaReserva } from "@/motor/token";
import type { TipoEmail } from "./fila";
import { montarEmail, type DadosEmail } from "./modelos";

// Envio dos emails em fila. Corre a seguir a cada operação que os cria (fora da transacção)
// e, na fase 5, também numa tarefa agendada que repete os que falharam.

export type Mensagem = {
  para: string;
  responderPara: string | null;
  assunto: string;
  html: string;
  texto: string;
  /** Chave de idempotência no prestador: o mesmo email nunca sai duas vezes. */
  chave: string;
  tipo: string;
};

export type Transporte = { nome: string; enviar(m: Mensagem): Promise<string> };

/** Desenvolvimento e testes: nenhum email sai; fica um ficheiro .html e um .json (cabeçalhos) por email. */
export function transporteFicheiro(dir: string): Transporte {
  return {
    nome: "ficheiro",
    async enviar(m) {
      await mkdir(dir, { recursive: true });
      const nome = `${new Date().toISOString().replaceAll(":", "-")}-${m.chave.replaceAll(/[^a-z0-9-]/gi, "_")}`;
      await writeFile(path.join(dir, `${nome}.html`), m.html);
      await writeFile(
        path.join(dir, `${nome}.json`),
        JSON.stringify({ para: m.para, responderPara: m.responderPara, assunto: m.assunto, tipo: m.tipo, texto: m.texto }, null, 2),
      );
      return nome;
    },
  };
}

export function transporteResend(chaveApi: string, remetente: string): Transporte {
  const resend = new Resend(chaveApi);
  return {
    nome: "resend",
    async enviar(m) {
      const { data, error } = await resend.emails.send(
        {
          from: remetente,
          to: m.para,
          subject: m.assunto,
          html: m.html,
          text: m.texto,
          ...(m.responderPara ? { replyTo: m.responderPara } : {}),
        },
        { idempotencyKey: m.chave },
      );
      if (error) throw new Error(`Resend: ${error.name}`);
      return data?.id ?? "";
    },
  };
}

/** O Resend está escolhido mas falta a chave ou o remetente: os emails esperam na fila. */
export function emailsSemConfiguracao(): boolean {
  return process.env.EMAIL_TRANSPORTE === "resend" && (!process.env.RESEND_API_KEY || !process.env.EMAIL_REMETENTE);
}

/**
 * Transporte a partir do ambiente. Sem EMAIL_TRANSPORTE=resend, nenhum email sai (ficam em ficheiros).
 * Com resend mas sem chave ou remetente: null (os emails ficam pendentes até haver configuração).
 */
export function transporteDoAmbiente(): Transporte | null {
  if (process.env.EMAIL_TRANSPORTE === "resend") {
    if (emailsSemConfiguracao()) return null;
    return transporteResend(process.env.RESEND_API_KEY!, process.env.EMAIL_REMETENTE!);
  }
  return transporteFicheiro(process.env.EMAIL_DIR || ".data/emails");
}

const MAX_TENTATIVAS = 5;

/** Envia os emails pendentes. Devolve quantos foram enviados. Nunca lança: falhas ficam registadas. */
export async function enviarPendentes(
  bd: Bd,
  { transporte = transporteDoAmbiente(), siteUrl = process.env.SITE_URL ?? "" }: { transporte?: Transporte | null; siteUrl?: string } = {},
): Promise<number> {
  // Sem configuração do Resend: não tentar (as tentativas não se gastam); o painel avisa.
  if (!transporte) return 0;
  let enviados = 0;
  // Cada email pendente é tentado uma vez por ronda. Reservado com SKIP LOCKED: dois processos
  // a enviar ao mesmo tempo nunca apanham o mesmo email.
  const ids = await bd
    .select({ id: emails.id })
    .from(emails)
    .where(and(eq(emails.estado, "pendente"), lt(emails.tentativas, MAX_TENTATIVAS)))
    .orderBy(asc(emails.id))
    .limit(100);
  for (const { id } of ids) {
    const feito = await bd.transaction(async (tx) => {
      const [email] = await tx
        .select()
        .from(emails)
        .where(and(eq(emails.id, id), eq(emails.estado, "pendente")))
        .for("update", { skipLocked: true });
      if (!email) return null;

      try {
        const dados = await dadosDoEmail(tx, email.reservaId!, siteUrl);
        const montado = montarEmail(email.tipo as TipoEmail, dados.email);
        const referencia = await transporte.enviar({
          para: email.destinatario,
          responderPara: email.tipo.startsWith("prop_") ? null : dados.responderPara,
          ...montado,
          chave: `casa23-email-${email.id}`,
          tipo: email.tipo,
        });
        await tx
          .update(emails)
          .set({ estado: "enviado", enviadoEm: new Date(), referencia, tentativas: email.tentativas + 1, erro: null })
          .where(eq(emails.id, email.id));
        return true;
      } catch (e) {
        // Só a primeira linha da falha, curta: nunca a mensagem completa (pode conter dados pessoais).
        const motivo = e instanceof Error ? e.message.split("\n")[0]!.slice(0, 120) : "erro";
        const tentativas = email.tentativas + 1;
        await tx
          .update(emails)
          .set({ tentativas, erro: motivo, estado: tentativas >= MAX_TENTATIVAS ? "falhado" : "pendente" })
          .where(eq(emails.id, email.id));
        console.error(`[casa23] Email ${email.id} (${email.tipo}) falhou: ${motivo}`);
        return false;
      }
    });
    if (feito) enviados++;
  }
  return enviados;
}

async function dadosDoEmail(bd: Executor, reservaId: string, siteUrl: string): Promise<{ email: DadosEmail; responderPara: string | null }> {
  const [r] = await bd
    .select({ reserva: reservas, hospede: hospedes })
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(eq(reservas.id, reservaId));
  if (!r) throw new Error("Reserva inexistente");
  const [defs] = await bd.select().from(definicoes).where(eq(definicoes.id, 1));
  const [checkin] = await bd.select({ em: checkins.preenchidoEm }).from(checkins).where(eq(checkins.reservaId, reservaId));
  const { reserva, hospede } = r;
  return {
    responderPara: defs?.emailProprietario ?? null,
    email: {
      codigo: reserva.codigo,
      entrada: reserva.entrada,
      saida: reserva.saida,
      hospedes: reserva.hospedes,
      totalCent: reserva.totalCent,
      prazo: reserva.prazo,
      idioma: reserva.idioma,
      condicoes: reserva.condicoes,
      linhasPreco: reserva.linhasPreco,
      hospede: {
        nome: hospede?.nome ?? "",
        email: hospede?.email ?? null,
        telemovel: hospede?.telemovel ?? null,
        pais: hospede?.pais ?? null,
      },
      mensagem: reserva.mensagem,
      pagamento: { iban: defs?.iban ?? null, mbway: defs?.mbway ?? null },
      // A morada só vai por email com a reserva confirmada e paga (a mesma regra da página da reserva).
      chegada:
        reserva.estadoPagamento === "pago" && (reserva.estado === "confirmada" || reserva.estado === "concluida")
          ? { morada: defs?.morada ?? null, indicacoes: defs?.indicacoesChegada ?? null, mapaUrl: defs?.moradaMapaUrl ?? null }
          : null,
      checkinFeito: !!checkin,
      ligacao: siteUrl + caminhoReserva(reserva.idioma, tokenDaReserva(reserva.id)),
    },
  };
}

/** Quantos emails estão por enviar (para o painel e os testes). */
export async function contarPendentes(bd: Bd): Promise<number> {
  const [r] = await bd.select({ n: sql<number>`count(*)::int` }).from(emails).where(eq(emails.estado, "pendente"));
  return r?.n ?? 0;
}
