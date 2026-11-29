import { partes, type Dia } from "@/lib/datas";

// Formatação no painel (sempre PT, hora de Lisboa).

// Abreviaturas da maqueta ("sex, 4 dez"): compostas à mão, porque o formato abreviado do Intl
// varia entre o Node e os navegadores ("sábado, 28/11").
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const diaMes = (dia: Dia) => {
  const [, m, d] = partes(dia);
  return `${d} ${MESES[m - 1]}`;
};

/** "sex, 4 dez" */
export function diaCurto(dia: Dia): string {
  const [a, m, d] = partes(dia);
  return `${SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}, ${diaMes(dia)}`;
}

/** "11 – 13 dez" ou "30 nov – 2 dez" */
export function intervalo(entrada: Dia, saida: Dia): string {
  const mesmoMes = entrada.slice(0, 7) === saida.slice(0, 7);
  return mesmoMes ? `${partes(entrada)[2]} – ${diaMes(saida)}` : `${diaMes(entrada)} – ${diaMes(saida)}`;
}

const partesLisboa = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "sáb, 28 nov, 23:40" (hora de Lisboa) */
export function instante(quando: Date): string {
  const p = Object.fromEntries(partesLisboa.formatToParts(quando).map((x) => [x.type, x.value]));
  return `${diaCurto(`${p.year}-${p.month}-${p.day}`)}, ${p.hour}:${p.minute}`;
}

export const euros = (cent: number | null) =>
  cent === null
    ? "—"
    : new Intl.NumberFormat("pt-PT", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: cent % 100 === 0 ? 0 : 2,
      }).format(cent / 100);

/** Valor para um campo de formulário: 9550 → "95,50". */
export const eurosCampo = (cent: number | null) =>
  cent === null ? "" : cent % 100 === 0 ? String(cent / 100) : (cent / 100).toFixed(2).replace(".", ",");

/** "restam 23 h" / "restam 40 min" / "terminou" */
export function tempoRestante(prazo: Date | null, agora: Date): string {
  if (!prazo) return "";
  const min = Math.floor((prazo.getTime() - agora.getTime()) / 60_000);
  if (min <= 0) return "terminou";
  return min >= 60 ? `restam ${Math.floor(min / 60)} h` : `restam ${min} min`;
}

export const ESTADO = {
  pendente: "Pendente",
  em_pagamento: "Em pagamento",
  confirmada: "Confirmada",
  concluida: "Concluída",
  recusada: "Recusada",
  expirada: "Expirada",
  cancelada: "Cancelada",
} as const;

export const PAGAMENTO = {
  por_pagar: "Por pagar",
  pago: "Paga",
  reembolso_parcial: "Reembolso parcial",
  reembolsado: "Reembolsada",
} as const;

export const ORIGEM = { site: "Site", manual: "Manual", airbnb: "Airbnb" } as const;

export const BOTAO_PRINCIPAL =
  "inline-flex min-h-toque items-center justify-center rounded-full bg-poente px-6 font-bold text-white no-underline hover:bg-poente-escuro hover:text-white disabled:opacity-50";
export const BOTAO_SECUNDARIO =
  "inline-flex min-h-toque items-center justify-center rounded-full border-2 border-eucalipto bg-transparent px-6 font-bold text-carvao no-underline hover:bg-areia-clara hover:text-carvao disabled:opacity-50";
export const CARTAO = "rounded-lg bg-white p-4";
export const CAMPO =
  "min-h-toque w-full rounded-md border border-contorno bg-white px-3 py-2 text-base focus:outline-2 focus:outline-offset-1 focus:outline-eucalipto";
