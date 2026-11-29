"use server";

import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { enviarPendentes } from "@/emails/envio";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { diaEmLisboa } from "@/lib/datas";
import { obterIcal, sincronizarAirbnb } from "@/airbnb/sincronizar";
import { lerDefinicoes, lerTarifario, modalidadeEfectiva, periodosOcupados } from "@/motor/bd";
import { estadiaLivre, noitesOcupadas } from "@/motor/disponibilidade";
import { calcularOrcamento } from "@/motor/precos";
import { dataValida, validarEstadia } from "@/motor/regras";
import { criarReserva } from "@/motor/reservas";
import { dentroDoLimite, ipDoPedido } from "@/servidor/limite";
import type { LinhaPreco } from "@/db/schema";

// Acções do percurso de reserva. Tudo é calculado e verificado no servidor:
// o navegador só mostra o que recebe daqui.

export type Simulacao =
  | { ok: true; noites: number; linhas: LinhaPreco[]; totalCent: number }
  | { ok: false; erro: "datas_ocupadas" | "estadia" | "sem_precos" };

const dia = z.string().refine(dataValida);

/** Preço da estadia escolhida (e se as datas ainda estão livres). */
export async function simularEstadia(entrada: string, saida: string, hospedes: number): Promise<Simulacao> {
  const pedido = z.object({ entrada: dia, saida: dia, hospedes: z.number().int() }).safeParse({ entrada, saida, hospedes });
  if (!pedido.success) return { ok: false, erro: "estadia" };
  const bd = db();
  const defs = await lerDefinicoes(bd);
  const tarifario = await lerTarifario(bd, defs);
  const limites = { hoje: diaEmLisboa(), antecedenciaDias: defs.antecedenciaDias, horizonteMeses: defs.horizonteMeses };
  const erros = validarEstadia(pedido.data, "site", limites, tarifario);
  if (erros.includes("sem_precos")) return { ok: false, erro: "sem_precos" };
  if (erros.length) return { ok: false, erro: "estadia" };
  const ocupadas = noitesOcupadas(await periodosOcupados(bd, entrada, saida), entrada, saida);
  if (!estadiaLivre(entrada, saida, ocupadas)) return { ok: false, erro: "datas_ocupadas" };
  const o = calcularOrcamento(entrada, saida, tarifario)!;
  return { ok: true, noites: o.noites, linhas: o.linhas, totalCent: o.totalCent };
}

export type CampoErro = "nome" | "email" | "telemovel" | "pais" | "aceito";
export type EstadoEnvio = {
  erro?: "datas_ocupadas" | "limite" | "geral" | "estadia" | "campos";
  campos?: CampoErro[];
};

const formulario = z.object({
  locale: z.enum(routing.locales),
  entrada: dia,
  saida: dia,
  hospedes: z.coerce.number().int().min(1).max(4),
  chave: z.uuid(),
  nome: z.string().trim().min(2).max(120),
  email: z.email().max(200),
  telemovel: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{6,25}$/)
    .refine((v) => v.replace(/\D/g, "").length >= 6),
  pais: z.string().regex(/^[A-Z]{2}$/),
  mensagem: z.string().trim().max(1000).optional(),
  aceito: z.literal("on"),
});

export async function enviarReserva(_anterior: EstadoEnvio, form: FormData): Promise<EstadoEnvio> {
  // Campo armadilha: invisível para pessoas, preenchido por robôs.
  if (String(form.get("website") ?? "") !== "") return { erro: "geral" };

  const dados = formulario.safeParse(Object.fromEntries(form));
  if (!dados.success) {
    const campos = [...new Set(dados.error.issues.map((i) => String(i.path[0])))].filter((c): c is CampoErro =>
      ["nome", "email", "telemovel", "pais", "aceito"].includes(c),
    );
    return campos.length ? { erro: "campos", campos } : { erro: "estadia" };
  }
  const d = dados.data;

  if (!dentroDoLimite(`reserva:${await ipDoPedido()}`)) return { erro: "limite" };

  const bd = db();
  let resultado;
  try {
    // Reserva imediata (C): antes de gravar, ler de novo o Airbnb se a última leitura tiver mais de 2 minutos.
    // Se a leitura falhar, nada muda; e se o Airbnb ficar por ler demasiado tempo, o site passa a pedido (A).
    const defs = await lerDefinicoes(bd);
    if (modalidadeEfectiva(defs) !== "A" && (!defs.airbnbLidoEm || Date.now() - defs.airbnbLidoEm.getTime() > 2 * 60_000)) {
      await sincronizarAirbnb(bd, { obter: (url) => obterIcal(url, 8_000) }).catch(() => undefined);
    }
    resultado = await criarReserva(bd, {
      entrada: d.entrada,
      saida: d.saida,
      hospedes: d.hospedes,
      hospede: { nome: d.nome, email: d.email, telemovel: d.telemovel, pais: d.pais },
      idioma: d.locale,
      mensagem: d.mensagem || null,
      origem: "site",
      chaveIdempotencia: d.chave,
    });
  } catch (e) {
    console.error("[casa23] Falha ao criar reserva:", e instanceof Error ? e.name : "erro");
    return { erro: "geral" };
  }
  if (!resultado.ok) return { erro: resultado.erro === "datas_ocupadas" ? "datas_ocupadas" : "estadia" };

  // Emails depois de responder (não atrasam o hóspede). Falhas ficam na fila para nova tentativa.
  after(() => enviarPendentes(db()));
  redirect({ href: { pathname: "/reserva/[token]", params: { token: resultado.token } }, locale: d.locale });
  return {};
}
