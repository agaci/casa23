"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { guardarCheckin } from "@/checkin/bd";
import { hospedeEntrada, validarHospede, type CampoErrado, type HospedeGuardado } from "@/checkin/dados";
import { db } from "@/db";
import { diaEmLisboa } from "@/lib/datas";
import { idPorToken } from "@/motor/consulta";
import { dentroDoLimite, ipDoPedido } from "@/servidor/limite";

// Check-in online, a partir da página privada da reserva (o token da ligação é a autorização).
// Tudo é validado e normalizado aqui; o navegador nunca recebe de volta os dados enviados.

export type ResultadoCheckin =
  | { ok: true }
  | { ok: false; erro: "campos"; campos: { indice: number; campos: CampoErrado[] }[] }
  | { ok: false; erro: "geral" | "fechado" | "limite" | "declaracao" };

const pedido = z.object({ hospedes: z.array(hospedeEntrada).min(1).max(6), declaracao: z.literal(true) });

export async function enviarCheckin(token: string, dados: unknown): Promise<ResultadoCheckin> {
  if (!dentroDoLimite(`checkin:${await ipDoPedido()}`, Date.now(), 20)) return { ok: false, erro: "limite" };
  const reservaId = await idPorToken(db(), token);
  if (!reservaId) return { ok: false, erro: "geral" };
  const p = pedido.safeParse(dados);
  if (!p.success) {
    const declaracao = p.error.issues.some((i) => i.path[0] === "declaracao");
    return { ok: false, erro: declaracao ? "declaracao" : "geral" };
  }

  const hoje = diaEmLisboa();
  const hospedes: HospedeGuardado[] = [];
  const erros: { indice: number; campos: CampoErrado[] }[] = [];
  p.data.hospedes.forEach((h, indice) => {
    const v = validarHospede(h, hoje);
    if (v.ok) hospedes.push(v.hospede);
    else erros.push({ indice, campos: v.campos });
  });
  if (erros.length) return { ok: false, erro: "campos", campos: erros };

  const r = await guardarCheckin(db(), reservaId, hospedes);
  if (!r.ok) return { ok: false, erro: r.erro === "fechado" ? "fechado" : "geral" };
  refresh();
  return { ok: true };
}
