import { z } from "zod";
import { PAISES_SIBA } from "@/content/siba-paises";
import type { UnidadeSiba } from "@/db/schema";
import type { Dia } from "@/lib/datas";

// Dados do boletim de alojamento (SIBA), validados e normalizados como o SIBA os aceita.
// Fonte: siba.ssi.gov.pt › Ajuda › Modos de envio (formato do ficheiro e "Tipos de Campo") e Manual v1.5.
// Hóspedes com nacionalidade portuguesa não fazem boletim: deles só se guarda a nacionalidade.

export const CODIGOS_PAISES = new Set(PAISES_SIBA.map(([c]) => c));
export const PORTUGAL = "PRT";
export const TIPOS_DOCUMENTO = ["P", "B", "O"] as const; // Passaporte, Bilhete de Identidade, Outro

/** Letras que o SIBA aceita nos nomes ("Alfabético Nome"), além de A–Z, espaço, hífen e apóstrofo. */
const ACENTOS_NOME = "ÇÃÁÀÉÊÍÕÔÓÚ";
const SUBSTITUICOES: Record<string, string> = { ß: "SS", Æ: "AE", Œ: "OE", Ø: "O", Ł: "L", Đ: "D", Þ: "TH", Ð: "D", Ħ: "H", Ŋ: "N", Ŧ: "T", Ĳ: "IJ" };

function transliterar(letra: string, manter: string): string {
  if (/[A-Z]/.test(letra) || manter.includes(letra)) return letra;
  if (SUBSTITUICOES[letra]) return SUBSTITUICOES[letra];
  const base = letra.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return /^[A-Z]+$/.test(base) ? base : "";
}

function normalizar(texto: string, manter: string, outros: RegExp, max: number): string {
  const maiusculas = texto.normalize("NFC").toLocaleUpperCase("pt-PT").replace(/[’`´]/g, "'");
  let r = "";
  for (const c of maiusculas) r += outros.test(c) ? c : transliterar(c, manter);
  return r.replace(/\s+/g, " ").trim().slice(0, max).trim();
}

/** Apelido e nome: maiúsculas A–Z, Ç Ã Á À É Ê Í Õ Ô Ó Ú, apóstrofo, hífen, espaço (máx. 40). */
export const nomeSiba = (t: string) => normalizar(t, ACENTOS_NOME, /[ '\-]/, 40);
/** Locais: maiúsculas A–Z, espaço, hífen, aspas, apóstrofo, vírgula e ponto ("Alfabético Limitado", máx. 30). */
export const localSiba = (t: string) => normalizar(t, "", /[ \-"',.]/, 30);
/**
 * Nome e morada da unidade no cabeçalho do .DAT: como os locais, mas com algarismos (n.º de porta).
 * A tabela publicada diz "Alfabético Limitado" (sem algarismos); por confirmar no primeiro envio real.
 */
export const moradaSiba = (t: string) => normalizar(t, "", /[ \-"',.0-9]/, 40);
/** Documento: só A–Z e 0–9, sem espaços (máx. 16). */
export const documentoSiba = (t: string) => normalizar(t, "", /[0-9]/, 40).replace(/[^A-Z0-9]/g, "").slice(0, 16);

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const pais = z.string().refine((c) => CODIGOS_PAISES.has(c), "país");

/** O que chega do formulário (um hóspede). */
export const hospedeEntrada = z.discriminatedUnion("portugues", [
  z.object({ portugues: z.literal(true) }),
  z.object({
    portugues: z.literal(false),
    nacionalidade: pais.refine((c) => c !== PORTUGAL),
    apelido: z.string().max(120),
    nome: z.string().max(120),
    dataNascimento: dia,
    localNascimento: z.string().max(120),
    tipoDocumento: z.enum(TIPOS_DOCUMENTO),
    numeroDocumento: z.string().max(40),
    paisEmissor: pais,
    paisResidencia: pais,
    localResidencia: z.string().max(120),
  }),
]);
export type HospedeEntrada = z.infer<typeof hospedeEntrada>;

/** O que se guarda (cifrado) e se comunica: já no formato do SIBA. */
export type Boletim = {
  nacionalidade: string;
  apelido: string;
  nome: string;
  dataNascimento: Dia;
  localNascimento: string;
  tipoDocumento: (typeof TIPOS_DOCUMENTO)[number];
  numeroDocumento: string;
  paisEmissor: string;
  paisResidencia: string;
  localResidencia: string;
};
export type HospedeGuardado = { portugues: true } | ({ portugues: false } & Boletim);

export type CampoErrado = "apelido" | "dataNascimento" | "numeroDocumento";

/** Normaliza e valida um hóspede. `hoje` para a data de nascimento (tem de ser anterior). */
export function validarHospede(h: HospedeEntrada, hoje: Dia): { ok: true; hospede: HospedeGuardado } | { ok: false; campos: CampoErrado[] } {
  if (h.portugues) return { ok: true, hospede: { portugues: true } };
  const b: Boletim = {
    nacionalidade: h.nacionalidade,
    apelido: nomeSiba(h.apelido),
    nome: nomeSiba(h.nome),
    dataNascimento: h.dataNascimento,
    localNascimento: localSiba(h.localNascimento),
    tipoDocumento: h.tipoDocumento,
    numeroDocumento: documentoSiba(h.numeroDocumento),
    paisEmissor: h.paisEmissor,
    paisResidencia: h.paisResidencia,
    localResidencia: localSiba(h.localResidencia),
  };
  const campos: CampoErrado[] = [];
  if (!b.apelido) campos.push("apelido");
  if (!(b.dataNascimento < hoje && b.dataNascimento >= "1900-01-01")) campos.push("dataNascimento");
  if (!b.numeroDocumento) campos.push("numeroDocumento");
  return campos.length ? { ok: false, campos } : { ok: true, hospede: { portugues: false, ...b } };
}

// --- Ficheiro .DAT ("Upload de Ficheiros") -----------------------------------------------------
// Registos: 0 cabeçalho, 1 boletim, 9 resumo. Cada campo termina com "|". Datas AAAAMMDD.
// Por confirmar no primeiro envio real (não publicado): codificação (usamos Latin-1, que tem todas as
// letras permitidas), fim de linha (CRLF) e o formato do nome (NIF + estabelecimento + n.º do ficheiro).

const aaaammdd = (d: Dia | null) => (d ? d.replaceAll("-", "") : "");
const digitos = (t: string, max: number) => t.replace(/\D/g, "").slice(0, max);

export type MovimentoSiba = { boletim: Boletim; entrada: Dia; saida: Dia | null };

export function ficheiroDat(unidade: UnidadeSiba, movimentos: MovimentoSiba[], numero: number, hoje: Dia): { nome: string; conteudo: Buffer } {
  const [cp4 = "", cp3 = ""] = unidade.codigoPostal.split("-");
  const estabelecimento = String(unidade.estabelecimento).padStart(2, "0");
  const linha = (campos: (string | number)[]) => campos.map((c) => `${c}|`).join("");
  const linhas = [
    linha([
      0,
      "BA03",
      digitos(unidade.nif, 9),
      estabelecimento,
      moradaSiba(unidade.nome),
      moradaSiba(unidade.morada),
      localSiba(unidade.localidade),
      digitos(cp4, 4),
      digitos(cp3, 3),
      digitos(unidade.telefone, 10),
      "",
      localSiba(unidade.contacto).slice(0, 40),
      unidade.email.toUpperCase().slice(0, 140),
    ]),
    ...movimentos.map(({ boletim: b, entrada, saida }) =>
      linha([
        1,
        b.apelido,
        b.nome,
        b.nacionalidade,
        b.localNascimento,
        aaaammdd(b.dataNascimento),
        b.numeroDocumento,
        b.tipoDocumento,
        b.paisEmissor,
        b.paisResidencia,
        b.localResidencia,
        aaaammdd(entrada),
        aaaammdd(saida),
      ]),
    ),
  ];
  const n5 = (n: number) => String(n).padStart(5, "0");
  linhas.push(linha([9, n5(linhas.length + 1), aaaammdd(hoje), n5(numero)]));
  return {
    nome: `${digitos(unidade.nif, 9)}${estabelecimento}${n5(numero)}.DAT`,
    conteudo: Buffer.from(linhas.join("\r\n") + "\r\n", "latin1"),
  };
}
