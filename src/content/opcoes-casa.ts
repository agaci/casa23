import { z } from "zod";

// Opções da casa editáveis no painel (Definições) e mostradas no site.
// Os textos de cada opção estão traduzidos em messages/*.json; aqui só os valores.

/** Texto livre escrito pelo proprietário nos três idiomas. */
export type TextoIdiomas = { pt: string; en: string; es: string };

// --- Tom das fotografias -------------------------------------------------------------------

/** Ajuste aplicado a todas as fotografias do site (filtro CSS), em percentagem. */
export type TomFotos = { brilho: number; contraste: number; saturacao: number; calor: number };

export const LIMITES_TOM = {
  brilho: { min: 70, max: 130 },
  contraste: { min: 70, max: 140 },
  saturacao: { min: 40, max: 140 },
  calor: { min: 0, max: 40 },
} as const satisfies Record<keyof TomFotos, { min: number; max: number }>;

/** Valores iniciais (p): fotografias vivas, ligeiramente quentes, próximas da paleta do site. */
export const TOM_FOTOS_INICIAL: TomFotos = { brilho: 100, contraste: 105, saturacao: 95, calor: 8 };

const percentagem = (k: keyof TomFotos) => z.coerce.number().int().min(LIMITES_TOM[k].min).max(LIMITES_TOM[k].max);
export const tomFotosSchema = z.object({
  brilho: percentagem("brilho"),
  contraste: percentagem("contraste"),
  saturacao: percentagem("saturacao"),
  calor: percentagem("calor"),
});

/** Filtro CSS correspondente (calor = sépia). */
export function filtroFotos(t: TomFotos): string {
  return `brightness(${t.brilho}%) contrast(${t.contraste}%) saturate(${t.saturacao}%) sepia(${t.calor}%)`;
}

// --- Comodidades ---------------------------------------------------------------------------

/** Pela ordem em que aparecem no site. Texto: PaginaCasa.comodidade{Chave com maiúscula}. */
export const COMODIDADES = [
  "entrada",
  "cozinha",
  "maquinas",
  "cafe",
  "boasVindas",
  "wifi",
  "ar",
  "tv",
  "estacionamento",
  "carregamento",
  "roupa",
] as const;
export type Comodidade = (typeof COMODIDADES)[number];

/** Confirmadas pelo proprietário a 2026-11-28 (entrada autónoma e boas-vindas a 2026-11-29). */
export const COMODIDADES_INICIAIS: Comodidade[] = [...COMODIDADES];

// --- Regras da casa ------------------------------------------------------------------------

/** "sim" = permitido, "nao" = não permitido. Festas: null = não mencionar. */
export type RegrasCasa = { animais: "sim" | "nao"; fumar: "sim" | "nao"; festas: "sim" | "nao" | null };

/** Confirmadas pelo proprietário a 2026-11-28 (animais e fumar: não). */
export const REGRAS_INICIAIS: RegrasCasa = { animais: "nao", fumar: "nao", festas: null };

/**
 * Lê o texto livre "outras" dos três idiomas de um formulário. Cada linha é um item.
 * Tudo vazio: null. Só alguns idiomas: erro (o site mostraria regras diferentes conforme o idioma).
 */
export function lerOutras(form: FormData, prefixo: string): { ok: true; valor: TextoIdiomas | null } | { ok: false } {
  const v = (l: string) =>
    String(form.get(`${prefixo}_${l}`) ?? "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .join("\n")
      .slice(0, 1000);
  const valor = { pt: v("pt"), en: v("en"), es: v("es") };
  const preenchidos = Object.values(valor).filter(Boolean).length;
  if (preenchidos === 0) return { ok: true, valor: null };
  if (preenchidos < 3) return { ok: false };
  return { ok: true, valor };
}

/** Linhas de um texto livre (um item por linha). */
export function linhas(texto: string | undefined): string[] {
  return (texto ?? "").split("\n").filter(Boolean);
}
