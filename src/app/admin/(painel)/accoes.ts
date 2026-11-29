"use server";

// Acções do painel. TODAS começam por `await exigirProprietario()` (um teste verifica-o):
// sem sessão válida, com segundo factor e perfil de proprietário, nada é alterado.

import { randomBytes } from "node:crypto";
import { and, eq, gte, lt } from "drizzle-orm";
import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { completarReservaAirbnb, marcarEventoComoBloqueio, verificarAirbnbAntesDeAceitar } from "@/airbnb/completar";
import { sincronizarAirbnb } from "@/airbnb/sincronizar";
import { marcarComunicado } from "@/checkin/bd";
import { avaliacoes, definicoes, epocas, precosDia } from "@/db/schema";
import { COMODIDADES, lerOutras, TOM_FOTOS_INICIAL, tomFotosSchema } from "@/content/opcoes-casa";
import { db } from "@/db";
import { enviarPendentes } from "@/emails/envio";
import { EMAILS_HOSPEDE, EMAILS_PROPRIETARIO, type TipoEmail } from "@/emails/fila";
import { noites, somarDias } from "@/lib/datas";
import { codigoErroPg, lerTarifario, PG_SOBREPOSICAO } from "@/motor/bd";
import { calcularOrcamento } from "@/motor/precos";
import { dataValida } from "@/motor/regras";
import {
  criarBloqueio,
  criarReserva,
  guardarNotas,
  prolongarPrazo,
  registarPagamento,
  registarReembolso,
  reenviarEmail,
  removerBloqueio,
  transitarReserva,
} from "@/motor/reservas";
import { exigirProprietario } from "@/servidor/sessao";

export type Resultado = { ok: boolean; mensagem?: string };

const dia = z.string().refine(dataValida, "Data inválida");
const id = z.uuid();

/** "95", "95,5", "95.50", "1 234,00" → cêntimos inteiros. */
function centimos(texto: FormDataEntryValue | null): number | null {
  const limpo = String(texto ?? "").replace(/\s|€/g, "").replace(",", ".");
  if (limpo === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return NaN;
  return Math.round(Number(limpo) * 100);
}

function depois() {
  after(() => enviarPendentes(db()));
  refresh();
}

// --- Reservas --------------------------------------------------------------------------------

export async function aceitarPedido(reservaId: string): Promise<Resultado> {
  await exigirProprietario();
  const reserva = id.parse(reservaId);
  // Antes de aceitar, ler de novo o calendário do Airbnb: se entretanto entrou lá uma reserva nestas datas, não aceitar.
  const airbnb = await verificarAirbnbAntesDeAceitar(db(), reserva);
  if (airbnb.conflito) {
    refresh();
    return { ok: false, mensagem: "O Airbnb tem estas datas ocupadas. Resolva o conflito antes de aceitar (ver Hoje)." };
  }
  const r = await transitarReserva(db(), reserva, "confirmada");
  depois();
  if (!r.ok) return { ok: false, mensagem: "Este pedido já não pode ser aceite." };
  return {
    ok: true,
    mensagem:
      airbnb.leitura === "falhou"
        ? "Pedido aceite. Atenção: não foi possível ler o Airbnb agora; confirme lá que as datas estão livres."
        : "Pedido aceite. O hóspede recebe as instruções de pagamento.",
  };
}

export async function recusarPedido(reservaId: string): Promise<Resultado> {
  await exigirProprietario();
  const r = await transitarReserva(db(), id.parse(reservaId), "recusada");
  depois();
  return r.ok ? { ok: true, mensagem: "Pedido recusado. As datas ficaram livres." } : { ok: false, mensagem: "Este pedido já não pode ser recusado." };
}

export async function cancelarReserva(reservaId: string): Promise<Resultado> {
  await exigirProprietario();
  const r = await transitarReserva(db(), id.parse(reservaId), "cancelada");
  depois();
  return r.ok ? { ok: true, mensagem: "Reserva cancelada. As datas ficaram livres." } : { ok: false, mensagem: "Esta reserva já não pode ser cancelada." };
}

export async function prolongarPrazoAccao(reservaId: string): Promise<Resultado> {
  await exigirProprietario();
  const r = await prolongarPrazo(db(), id.parse(reservaId), 24);
  refresh();
  return r.ok ? { ok: true, mensagem: "Prazo prolongado 24 horas." } : { ok: false, mensagem: "Esta reserva não tem prazo a correr." };
}

export async function marcarPaga(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const reservaId = id.parse(form.get("reservaId"));
  const valor = centimos(form.get("valor"));
  if (Number.isNaN(valor)) return { ok: false, mensagem: "Valor inválido." };
  const meio = z.enum(["transferencia", "mbway", "numerario", "outro"]).parse(form.get("meio"));
  const r = await registarPagamento(db(), reservaId, { meio, valorCent: valor ?? undefined, referencia: String(form.get("referencia") ?? "") || null });
  depois();
  return r.ok ? { ok: true, mensagem: "Pagamento registado. O hóspede recebe a ligação para a chegada." } : { ok: false, mensagem: "Não foi possível registar o pagamento." };
}

export async function registarReembolsoAccao(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const valor = centimos(form.get("valor"));
  if (!valor || Number.isNaN(valor)) return { ok: false, mensagem: "Indique o valor devolvido." };
  const r = await registarReembolso(db(), id.parse(form.get("reservaId")), { valorCent: valor, meio: String(form.get("meio") ?? "transferencia") });
  refresh();
  if (r.ok) return { ok: true, mensagem: "Reembolso registado." };
  return { ok: false, mensagem: r.erro === "nada_pago" ? "Esta reserva não tem pagamentos." : "O valor é superior ao recebido." };
}

export async function reenviarEmailAccao(reservaId: string, tipo: string): Promise<Resultado> {
  await exigirProprietario();
  const t = z.enum([...EMAILS_HOSPEDE, ...EMAILS_PROPRIETARIO]).parse(tipo) as TipoEmail;
  await reenviarEmail(db(), id.parse(reservaId), t);
  depois();
  return { ok: true, mensagem: "Email posto de novo na fila de envio." };
}

export async function guardarNotasAccao(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const texto = (k: string) => String(form.get(k) ?? "").trim().slice(0, 4000) || null;
  await guardarNotas(db(), id.parse(form.get("reservaId")), { notas: texto("notas"), numeroFactura: texto("numeroFactura") });
  refresh();
  return { ok: true, mensagem: "Guardado." };
}

export async function criarReservaManual(_: Resultado, form: FormData): Promise<Resultado & { reservaId?: string }> {
  await exigirProprietario();
  const dados = z
    .object({
      entrada: dia,
      saida: dia,
      hospedes: z.coerce.number().int().min(1).max(6),
      nome: z.string().trim().min(2).max(120),
      email: z.union([z.email(), z.literal("")]),
      telemovel: z.string().trim().max(30),
      pais: z.string().trim().max(2),
      idioma: z.enum(["pt", "en", "es"]),
      pagamento: z.enum(["por_pagar", "transferencia", "mbway", "numerario", "outro"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!dados.success) return { ok: false, mensagem: "Verifique as datas, o número de hóspedes e o nome." };
  const d = dados.data;
  const total = centimos(form.get("total"));
  if (Number.isNaN(total)) return { ok: false, mensagem: "Valor total inválido." };
  const r = await criarReserva(db(), {
    entrada: d.entrada,
    saida: d.saida,
    hospedes: d.hospedes,
    hospede: { nome: d.nome, email: d.email || null, telemovel: d.telemovel || null, pais: d.pais || null },
    idioma: d.idioma,
    origem: "manual",
    totalManualCent: total,
    pagaManual: d.pagamento === "por_pagar" ? null : { meio: d.pagamento },
    notificarHospede: form.get("notificar") === "on" && !!d.email,
    chaveIdempotencia: String(form.get("chave") ?? "") || null,
  });
  depois();
  if (r.ok) return { ok: true, mensagem: `Reserva ${r.reserva.codigo} criada.`, reservaId: r.reserva.id };
  return { ok: false, mensagem: r.erro === "datas_ocupadas" ? "Essas datas já estão ocupadas." : "Verifique as datas e o número de hóspedes." };
}

// --- Calendário ------------------------------------------------------------------------------

export async function bloquearDatas(entrada: string, saida: string, motivo: string): Promise<Resultado> {
  await exigirProprietario();
  const r = await criarBloqueio(db(), { entrada: dia.parse(entrada), saida: dia.parse(saida), motivo: motivo.slice(0, 200) || null });
  refresh();
  return r.ok ? { ok: true, mensagem: "Datas bloqueadas." } : { ok: false, mensagem: "Há reservas ou bloqueios nessas datas." };
}

export async function desbloquear(bloqueioId: number): Promise<Resultado> {
  await exigirProprietario();
  const ok = await removerBloqueio(db(), z.number().int().positive().parse(bloqueioId));
  refresh();
  return ok ? { ok: true, mensagem: "Bloqueio retirado." } : { ok: false, mensagem: "Bloqueio não encontrado." };
}

/** Preço especial para cada noite de [entrada, saída). Valor vazio retira-o. */
export async function precoEspecial(entrada: string, saida: string, valor: string): Promise<Resultado> {
  await exigirProprietario();
  const inicio = dia.parse(entrada);
  const fim = dia.parse(saida);
  if (fim <= inicio) return { ok: false, mensagem: "Escolha pelo menos uma noite." };
  const cent = centimos(valor);
  if (Number.isNaN(cent)) return { ok: false, mensagem: "Valor inválido." };
  const bd = db();
  await bd.transaction(async (tx) => {
    await tx.delete(precosDia).where(and(gte(precosDia.dia, inicio), lt(precosDia.dia, fim)));
    if (cent !== null) await tx.insert(precosDia).values(noites(inicio, fim).map((n) => ({ dia: n, precoCent: cent })));
  });
  refresh();
  return { ok: true, mensagem: cent === null ? "Preço especial retirado." : "Preço especial guardado." };
}

// --- Preços ----------------------------------------------------------------------------------

export async function guardarPrecos(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const base = centimos(form.get("base"));
  const fds = centimos(form.get("fimDeSemana"));
  const limpeza = centimos(form.get("limpeza"));
  const minimo = Number(form.get("estadiaMinima"));
  if ([base, fds, limpeza].some((v) => Number.isNaN(v)) || !Number.isInteger(minimo) || minimo < 1 || minimo > 30) {
    return { ok: false, mensagem: "Verifique os valores." };
  }
  await db()
    .update(definicoes)
    .set({ precoBaseCent: base, precoFimDeSemanaCent: fds, limpezaCent: limpeza, estadiaMinima: minimo, exemplo: false, actualizadoEm: new Date() })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: "Preços guardados. As reservas já feitas não mudam." };
}

export async function guardarEpoca(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const dados = z
    .object({ nome: z.string().trim().min(1).max(60), primeira: dia, ultima: dia, minimo: z.string() })
    .safeParse(Object.fromEntries(form));
  const preco = centimos(form.get("preco"));
  if (!dados.success || !preco || Number.isNaN(preco)) return { ok: false, mensagem: "Preencha o nome, as datas e o preço." };
  const d = dados.data;
  if (d.ultima < d.primeira) return { ok: false, mensagem: "A última noite tem de ser depois da primeira." };
  const minimo = d.minimo.trim() === "" ? null : Number(d.minimo);
  if (minimo !== null && (!Number.isInteger(minimo) || minimo < 1 || minimo > 30)) return { ok: false, mensagem: "Mínimo inválido." };
  const valores = { nome: d.nome, periodo: { inicio: d.primeira, fim: somarDias(d.ultima, 1) }, precoNoiteCent: preco, estadiaMinima: minimo, exemplo: false };
  const epocaId = Number(form.get("id") || 0);
  try {
    if (epocaId) await db().update(epocas).set(valores).where(eq(epocas.id, epocaId));
    else await db().insert(epocas).values(valores);
  } catch (e) {
    if (codigoErroPg(e) === PG_SOBREPOSICAO) return { ok: false, mensagem: "Esta época sobrepõe-se a outra. Ajuste as datas." };
    throw e;
  }
  refresh();
  return { ok: true, mensagem: "Época guardada." };
}

export async function apagarEpoca(epocaId: number): Promise<Resultado> {
  await exigirProprietario();
  await db().delete(epocas).where(eq(epocas.id, z.number().int().positive().parse(epocaId)));
  refresh();
  return { ok: true, mensagem: "Época apagada." };
}

export type Simulacao = { ok: true; linhas: { texto: string; totalCent: number }[]; totalCent: number } | { ok: false; mensagem: string };

export async function simularPreco(entrada: string, saida: string): Promise<Simulacao> {
  await exigirProprietario();
  if (!dataValida(entrada) || !dataValida(saida) || saida <= entrada) return { ok: false, mensagem: "Escolha a entrada e a saída." };
  const o = calcularOrcamento(entrada, saida, await lerTarifario(db()));
  if (!o) return { ok: false, mensagem: "Defina primeiro o preço base." };
  return {
    ok: true,
    totalCent: o.totalCent,
    linhas: o.linhas.map((l) => ({
      texto: l.tipo === "noites" ? `${l.noites} ${l.noites === 1 ? "noite" : "noites"} × ${(l.precoNoiteCent / 100).toLocaleString("pt-PT")} €` : "Limpeza",
      totalCent: l.totalCent,
    })),
  };
}

// --- Definições ------------------------------------------------------------------------------

export async function guardarReservas(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const dados = z
    .object({
      modalidade: z.enum(["A", "C"]),
      prazoRespostaHoras: z.coerce.number().int().min(1).max(168),
      prazoPagamentoHoras: z.coerce.number().int().min(1).max(336),
      horaEntrada: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      horaSaida: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      reembolsoTotalDias: z.coerce.number().int().min(0).max(90),
      antecedenciaDias: z.coerce.number().int().min(0).max(30),
      horizonteMeses: z.coerce.number().int().min(1).max(24),
    })
    .safeParse(Object.fromEntries(form));
  if (!dados.success) return { ok: false, mensagem: "Verifique os valores." };
  const d = dados.data;
  await db()
    .update(definicoes)
    .set({
      modalidade: d.modalidade,
      prazoRespostaMin: d.prazoRespostaHoras * 60,
      prazoPagamentoMin: d.prazoPagamentoHoras * 60,
      cancelamentoAutomatico: form.get("cancelamentoAutomatico") === "on",
      horaEntrada: d.horaEntrada,
      horaSaida: d.horaSaida,
      reembolsoTotalDias: d.reembolsoTotalDias,
      antecedenciaDias: d.antecedenciaDias,
      horizonteMeses: d.horizonteMeses,
      actualizadoEm: new Date(),
    })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: "Guardado. Aplica-se só a novas reservas." };
}

export async function guardarDadosCasa(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const t = (k: string, max = 500) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const email = t("emailProprietario", 200);
  if (email && !z.email().safeParse(email).success) return { ok: false, mensagem: "Email inválido." };
  const whatsapp = t("whatsapp", 20)?.replace(/\D/g, "") || null;
  const url = (k: string) => {
    const v = t(k, 500);
    return v && /^https:\/\//.test(v) ? v : v ? NaN : null;
  };
  const mapa = url("moradaMapaUrl");
  const litigios = url("litigiosUrl");
  if (Number.isNaN(mapa) || Number.isNaN(litigios)) return { ok: false, mensagem: "As ligações têm de começar por https://" };
  const nif = t("titularNif", 20)?.replace(/\s/g, "") || null;
  if (nif && !/^\d{9}$/.test(nif)) return { ok: false, mensagem: "O NIF tem 9 algarismos." };
  await db()
    .update(definicoes)
    .set({
      emailProprietario: email,
      whatsapp,
      iban: t("iban", 40),
      mbway: t("mbway", 20),
      morada: t("morada"),
      indicacoesChegada: t("indicacoesChegada", 2000),
      moradaMapaUrl: mapa as string | null,
      rnal: t("rnal", 40),
      litigiosNome: t("litigiosNome", 200),
      litigiosUrl: litigios as string | null,
      titularNome: t("titularNome", 200),
      titularNif: nif,
      titularMorada: t("titularMorada", 300),
      actualizadoEm: new Date(),
    })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: "Dados da casa guardados." };
}

/** Comodidades, distâncias e regras da casa mostradas no site. */
export async function guardarOpcoesCasa(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const marcadas = form.getAll("comodidade").map(String);
  const comodidades = COMODIDADES.filter((c) => marcadas.includes(c));
  const comodidadesOutras = lerOutras(form, "comodidadesOutras");
  const regrasOutras = lerOutras(form, "regrasOutras");
  if (!comodidadesOutras.ok || !regrasOutras.ok) {
    return { ok: false, mensagem: "Os textos escritos à mão têm de estar nos três idiomas (ou ficar todos vazios)." };
  }
  const simNao = (k: string) => (form.get(k) === "sim" ? "sim" : "nao");
  const festas = form.get("festas");
  const distancia = (k: string) => String(form.get(k) ?? "").trim().slice(0, 40) || null;
  await db()
    .update(definicoes)
    .set({
      comodidades,
      comodidadesOutras: comodidadesOutras.valor,
      regras: { animais: simNao("animais"), fumar: simNao("fumar"), festas: festas === "sim" || festas === "nao" ? festas : null },
      regrasOutras: regrasOutras.valor,
      distanciaPraia: distancia("distanciaPraia"),
      distanciaMertola: distancia("distanciaMertola"),
      actualizadoEm: new Date(),
    })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: "Guardado. O site já mostra as alterações." };
}

/** Classificação no Airbnb mostrada no site (selo). Nota vazia: o selo desaparece. */
export async function guardarSeloAirbnb(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const textoNota = String(form.get("nota") ?? "").trim().replace(",", ".");
  const textoN = String(form.get("avaliacoes") ?? "").trim();
  const nota = textoNota ? Math.round(Number(textoNota) * 10) : null;
  const avaliacoes = textoN ? Number(textoN) : null;
  if (nota !== null && (!Number.isInteger(nota) || nota < 10 || nota > 50)) return { ok: false, mensagem: "A nota vai de 1,0 a 5,0." };
  if (avaliacoes !== null && (!Number.isInteger(avaliacoes) || avaliacoes < 0 || avaliacoes > 30000)) {
    return { ok: false, mensagem: "Número de avaliações inválido." };
  }
  await db()
    .update(definicoes)
    .set({
      airbnbNota: nota,
      airbnbAvaliacoes: avaliacoes,
      airbnbFavorito: form.get("favorito") === "on",
      airbnbTop5: form.get("top5") === "on",
      airbnbSuperhost: form.get("superhost") === "on",
      actualizadoEm: new Date(),
    })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: nota === null ? "Selo escondido." : "Classificação guardada. O site já mostra o selo." };
}

/** Tom comum das fotografias do site. */
export async function guardarTomFotos(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const repor = form.get("repor") !== null;
  let valor = TOM_FOTOS_INICIAL;
  if (!repor) {
    const r = tomFotosSchema.safeParse(Object.fromEntries(form));
    if (!r.success) return { ok: false, mensagem: "Valores fora dos limites." };
    valor = r.data;
  }
  await db().update(definicoes).set({ fotosTom: valor, actualizadoEm: new Date() }).where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: repor ? "Valores iniciais repostos." : "Tom das fotografias guardado." };
}

export async function airbnbActualizado(): Promise<Resultado> {
  await exigirProprietario();
  await db().update(definicoes).set({ airbnbPorActualizar: false }).where(eq(definicoes.id, 1));
  refresh();
  return { ok: true };
}

// --- Airbnb ----------------------------------------------------------------------------------

export async function sincronizarAgora(): Promise<Resultado> {
  await exigirProprietario();
  const r = await sincronizarAirbnb(db());
  depois();
  if (!r.ok) return { ok: false, mensagem: r.erro === "sem ligação do Airbnb" ? "Falta a ligação do Airbnb (Definições)." : `Não foi possível ler o Airbnb: ${r.erro}` };
  const partes = [`${r.eventos} ${r.eventos === 1 ? "evento" : "eventos"}`];
  if (r.novos) partes.push(`${r.novos} novo(s)`);
  if (r.removidos) partes.push(`${r.removidos} removido(s)`);
  if (r.conflitos) partes.push(`${r.conflitos} em conflito`);
  return { ok: true, mensagem: `Airbnb lido: ${partes.join(", ")}.` };
}

export async function guardarAirbnb(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const url = String(form.get("airbnbIcalUrl") ?? "").trim();
  // Só a ligação de exportação do próprio Airbnb (https, .ics): evita pedir endereços arbitrários a partir do servidor.
  if (url && !/^https:\/\/([\w-]+\.)*airbnb\.[a-z]{2,3}(\.[a-z]{2})?\/\S+$/i.test(url)) {
    return { ok: false, mensagem: "Cole a ligação de exportação do Airbnb (começa por https://www.airbnb… e acaba em .ics)." };
  }
  await db()
    .update(definicoes)
    .set({ airbnbIcalUrl: url || null, ...(url ? {} : { airbnbLidoEm: null }), actualizadoEm: new Date() })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: url ? "Ligação guardada. Use «Sincronizar agora» para a testar." : "Ligação retirada: o Airbnb deixa de ser lido." };
}

/** Cria (ou troca) o endereço secreto do calendário que o Airbnb importa. O antigo deixa de funcionar. */
export async function gerarLigacaoExportacao(): Promise<Resultado> {
  await exigirProprietario();
  await db().update(definicoes).set({ icalSegredo: randomBytes(24).toString("base64url"), actualizadoEm: new Date() }).where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: "Ligação criada. Cole-a no Airbnb (Calendário › Sincronizar calendários › Importar)." };
}

export async function completarAirbnb(_: Resultado, form: FormData): Promise<Resultado & { reservaId?: string }> {
  await exigirProprietario();
  const dados = z
    .object({
      eventoId: z.coerce.number().int().positive(),
      nome: z.string().trim().min(2).max(120),
      hospedes: z.coerce.number().int().min(1).max(6),
      email: z.union([z.email(), z.literal("")]),
      telemovel: z.string().trim().max(30),
      pais: z.string().trim().max(2),
      notas: z.string().trim().max(4000),
    })
    .safeParse({ email: "", telemovel: "", pais: "", notas: "", ...Object.fromEntries(form) });
  if (!dados.success) return { ok: false, mensagem: "Indique o nome e o número de hóspedes." };
  const total = centimos(form.get("total"));
  if (Number.isNaN(total)) return { ok: false, mensagem: "Valor inválido." };
  const d = dados.data;
  const r = await completarReservaAirbnb(db(), d.eventoId, {
    nome: d.nome,
    hospedes: d.hospedes,
    totalCent: total,
    email: d.email || null,
    telemovel: d.telemovel || null,
    pais: d.pais || null,
    notas: d.notas || null,
  });
  refresh();
  if (r.ok) return { ok: true, mensagem: "Reserva do Airbnb completada.", reservaId: r.reservaId };
  return { ok: false, mensagem: r.erro === "ja_completa" ? "Esta reserva do Airbnb já foi completada." : "Este evento do Airbnb já não existe." };
}

export async function marcarAirbnbComoBloqueio(eventoId: number): Promise<Resultado> {
  await exigirProprietario();
  await marcarEventoComoBloqueio(db(), z.number().int().positive().parse(eventoId));
  refresh();
  return { ok: true, mensagem: "Fica só como datas ocupadas." };
}

// --- Check-in e SIBA -------------------------------------------------------------------------

export async function marcarSibaComunicado(reservaId: string, qual: "entrada" | "saida"): Promise<Resultado> {
  await exigirProprietario();
  const r = await marcarComunicado(db(), id.parse(reservaId), z.enum(["entrada", "saida"]).parse(qual));
  refresh();
  if (r.ok) return { ok: true, mensagem: qual === "entrada" ? "Entrada marcada como comunicada." : "Saída marcada como comunicada." };
  const motivos = {
    sem_checkin: "Ainda não há check-in.",
    antes_do_dia: "Ainda não chegou o dia: o SIBA só aceita a entrada depois de o hóspede entrar (e a saída no dia da saída).",
    falta_entrada: "Marque primeiro a entrada.",
    apagado: "Os dados já foram apagados.",
  };
  return { ok: false, mensagem: motivos[r.erro] };
}

export async function guardarSiba(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const t = (k: string) => String(form.get(k) ?? "").trim();
  const modo = z.enum(["portal", "ficheiro", "ambos"]).safeParse(t("sibaModo"));
  const feriado = t("feriadoMunicipal");
  if (!modo.success) return { ok: false, mensagem: "Escolha o modo de envio." };
  if (feriado && !/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(feriado)) return { ok: false, mensagem: "Feriado municipal: mês e dia, ex. 06-24." };
  const unidade = z
    .object({
      nif: z.string().regex(/^\d{9}$/),
      estabelecimento: z.coerce.number().int().min(0).max(9999),
      nome: z.string().min(1).max(40),
      morada: z.string().min(1).max(40),
      localidade: z.string().min(1).max(30),
      codigoPostal: z.string().regex(/^\d{4}-\d{3}$/),
      telefone: z.string().regex(/^\d{9,10}$/),
      contacto: z.string().min(1).max(40),
      email: z.email().max(140),
    })
    .safeParse({
      nif: t("nif"),
      estabelecimento: t("estabelecimento") || "0",
      nome: t("nome"),
      morada: t("morada"),
      localidade: t("localidade"),
      codigoPostal: t("codigoPostal"),
      telefone: t("telefone").replace(/\D/g, ""),
      contacto: t("contacto"),
      email: t("email"),
    });
  // Os dados da unidade são opcionais (só servem para o ficheiro .DAT): todos ou nenhum.
  const algum = ["nif", "nome", "morada", "localidade", "codigoPostal", "telefone", "contacto", "email"].some((k) => t(k));
  if (algum && !unidade.success) {
    return { ok: false, mensagem: `Dados da unidade: verifique ${unidade.error.issues.map((i) => i.path.join(".")).join(", ")}.` };
  }
  await db()
    .update(definicoes)
    .set({ sibaModo: modo.data, feriadoMunicipal: feriado || null, sibaUnidade: algum && unidade.success ? unidade.data : null, actualizadoEm: new Date() })
    .where(eq(definicoes.id, 1));
  refresh();
  return { ok: true, mensagem: "Guardado." };
}

// --- Avaliações ------------------------------------------------------------------------------

export async function guardarAvaliacao(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirProprietario();
  const dados = z
    .object({
      autor: z.string().trim().min(1).max(80),
      texto: z.string().trim().min(1).max(2000),
      origem: z.enum(["airbnb", "google", "directa", "outra"]),
      dia,
      idioma: z.enum(["pt", "en", "es"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!dados.success) return { ok: false, mensagem: "Preencha o autor, o texto, a origem e a data." };
  await db().insert(avaliacoes).values(dados.data);
  refresh();
  return { ok: true, mensagem: "Avaliação guardada." };
}

export async function alternarAvaliacao(avaliacaoId: number, visivel: boolean): Promise<Resultado> {
  await exigirProprietario();
  await db().update(avaliacoes).set({ visivel }).where(eq(avaliacoes.id, z.number().int().positive().parse(avaliacaoId)));
  refresh();
  return { ok: true };
}

export async function apagarAvaliacao(avaliacaoId: number): Promise<Resultado> {
  await exigirProprietario();
  await db().delete(avaliacoes).where(eq(avaliacoes.id, z.number().int().positive().parse(avaliacaoId)));
  refresh();
  return { ok: true };
}
