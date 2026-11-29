import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { avaliacoes } from "@/db/schema";
import type { Comodidade, RegrasCasa, TextoIdiomas, TomFotos } from "@/content/opcoes-casa";
import { diaEmLisboa, somarDias, somarMeses, type Dia } from "@/lib/datas";
import { lerDefinicoes, lerTarifario, modalidadeEfectiva, periodosOcupados } from "@/motor/bd";
import { noitesOcupadas } from "@/motor/disponibilidade";
import { precoDesde, temPrecos } from "@/motor/precos";
import { primeiraEntrada, ultimaEntrada } from "@/motor/regras";

export type DadosPublicos = {
  hoje: Dia;
  /** Primeira e última data de entrada aceites. */
  primeiraEntrada: Dia;
  ultimaEntrada: Dia;
  condicoes: {
    horaEntrada: string;
    horaSaida: string;
    estadiaMinima: number;
    reembolsoTotalDias: number;
  };
  /** "Desde … por noite" (cêntimos) nos próximos 12 meses; null sem preços. */
  precoDesdeCent: number | null;
  aceitaReservas: boolean;
  /** Noites ocupadas (reservas, bloqueios, Airbnb) de hoje até ao fim do horizonte. */
  ocupadas: Set<Dia>;
  /** Para o percurso de reserva. */
  reserva: {
    modalidade: "A" | "B" | "C";
    prazoRespostaHoras: number;
    prazoPagamentoHoras: number;
    /** Épocas com estadia mínima própria (aplicada pela data de entrada). */
    minimosEpocas: { inicio: Dia; fim: Dia; minimo: number }[];
  };
  contactos: { whatsapp: string | null; email: string | null };
  rnal: string | null;
  litigios: { nome: string; url: string | null } | null;
  /** Titular do alojamento (termos e privacidade). */
  titular: { nome: string | null; nif: string | null; morada: string | null };
  distancias: { praia: string | null; mertola: string | null };
  comodidades: Comodidade[];
  comodidadesOutras: TextoIdiomas | null;
  regras: RegrasCasa;
  regrasOutras: TextoIdiomas | null;
  fotosTom: TomFotos;
  /** Classificação no Airbnb (selo); null sem nota ou sem número de avaliações. */
  selo: { nota: number; avaliacoes: number; favorito: boolean; top5: boolean; superhost: boolean } | null;
  /** Anos de conservação (política de privacidade). */
  conservacao: { contactosAnos: number; facturacaoAnos: number };
  avaliacoes: { id: number; autor: string; texto: string; origem: string; dia: Dia; idioma: "pt" | "en" | "es" }[];
};

/**
 * Dados do site que vêm da base de dados, lidos a cada pedido (uma vez por pedido, graças a `cache`).
 * Só é chamado dentro de <Suspense>: as páginas continuam estáticas e a compilação não precisa
 * da base de dados. Se a base de dados falhar, devolve null e o site mostra o resto.
 */
export const dadosPublicos = cache(async (): Promise<DadosPublicos | null> => {
  await connection();
  try {
    const bd = db();
    const defs = await lerDefinicoes(bd);
    const tarifario = await lerTarifario(bd, defs);
    const hoje = diaEmLisboa();
    const limites = { hoje, antecedenciaDias: defs.antecedenciaDias, horizonteMeses: defs.horizonteMeses };
    const inicio = primeiraEntrada(limites);
    const fim = somarDias(ultimaEntrada(limites), 1);
    const ate = somarMeses(hoje, defs.horizonteMeses + 1);
    const periodos = await periodosOcupados(bd, hoje, ate);
    return {
      hoje,
      primeiraEntrada: inicio,
      ultimaEntrada: ultimaEntrada(limites),
      condicoes: {
        horaEntrada: defs.horaEntrada,
        horaSaida: defs.horaSaida,
        estadiaMinima: defs.estadiaMinima,
        reembolsoTotalDias: defs.reembolsoTotalDias,
      },
      precoDesdeCent: precoDesde(inicio, fim, tarifario),
      aceitaReservas: temPrecos(tarifario),
      ocupadas: noitesOcupadas(periodos, hoje, ate),
      reserva: {
        modalidade: modalidadeEfectiva(defs),
        prazoRespostaHoras: Math.round(defs.prazoRespostaMin / 60),
        prazoPagamentoHoras: Math.round(defs.prazoPagamentoMin / 60),
        minimosEpocas: tarifario.epocas.flatMap((e) =>
          e.estadiaMinima === null ? [] : [{ inicio: e.inicio, fim: e.fim, minimo: e.estadiaMinima }],
        ),
      },
      contactos: { whatsapp: defs.whatsapp, email: defs.emailProprietario },
      rnal: defs.rnal,
      litigios: defs.litigiosNome ? { nome: defs.litigiosNome, url: defs.litigiosUrl } : null,
      titular: { nome: defs.titularNome, nif: defs.titularNif, morada: defs.titularMorada },
      distancias: { praia: defs.distanciaPraia, mertola: defs.distanciaMertola },
      comodidades: defs.comodidades,
      comodidadesOutras: defs.comodidadesOutras,
      regras: defs.regras,
      regrasOutras: defs.regrasOutras,
      fotosTom: defs.fotosTom,
      selo:
        defs.airbnbNota !== null && defs.airbnbAvaliacoes !== null
          ? {
              nota: defs.airbnbNota / 10,
              avaliacoes: defs.airbnbAvaliacoes,
              favorito: defs.airbnbFavorito,
              top5: defs.airbnbTop5,
              superhost: defs.airbnbSuperhost,
            }
          : null,
      conservacao: { contactosAnos: defs.conservarContactosAnos, facturacaoAnos: defs.conservarFacturacaoAnos },
      avaliacoes: await bd
        .select({
          id: avaliacoes.id,
          autor: avaliacoes.autor,
          texto: avaliacoes.texto,
          origem: avaliacoes.origem,
          dia: avaliacoes.dia,
          idioma: avaliacoes.idioma,
        })
        .from(avaliacoes)
        .where(eq(avaliacoes.visivel, true))
        .orderBy(desc(avaliacoes.dia))
        .limit(12),
    };
  } catch (e) {
    // Sem dados pessoais nem consultas no registo: só o tipo de falha.
    console.error("[casa23] Dados públicos indisponíveis:", e instanceof Error ? e.name : "erro");
    return null;
  }
});
