// Estados da reserva e transições permitidas (docs/02-site-e-reservas.md, "Estados").
// O estado do pagamento é independente (por pagar, pago, reembolso parcial, reembolsado).

export const ESTADOS = [
  "pendente",
  "em_pagamento",
  "confirmada",
  "concluida",
  "recusada",
  "expirada",
  "cancelada",
] as const;
export type EstadoReserva = (typeof ESTADOS)[number];

const TRANSICOES: Record<EstadoReserva, readonly EstadoReserva[]> = {
  pendente: ["confirmada", "recusada", "expirada", "cancelada"],
  em_pagamento: ["confirmada", "expirada"],
  confirmada: ["concluida", "cancelada"],
  concluida: [],
  recusada: [],
  expirada: [],
  cancelada: [],
};

export function podeTransitar(de: EstadoReserva, para: EstadoReserva): boolean {
  return TRANSICOES[de].includes(para);
}

/**
 * Estados cuja ocupação fica activa. Pendente, em pagamento e confirmada retêm as datas;
 * concluída mantém o registo (datas já passadas). Recusada, expirada e cancelada libertam-nas.
 */
export function ocupacaoActiva(estado: EstadoReserva): boolean {
  return estado !== "recusada" && estado !== "expirada" && estado !== "cancelada";
}

export type Modalidade = "A" | "B" | "C";

/** Estado com que nasce a reserva e o prazo que fica a correr. */
export function estadoInicial(
  origem: "site" | "manual",
  modalidade: Modalidade,
): { estado: EstadoReserva; prazo: "resposta" | "pagamento_online" | "pagamento" | null } {
  if (origem === "manual") return { estado: "confirmada", prazo: null };
  switch (modalidade) {
    case "A":
      return { estado: "pendente", prazo: "resposta" };
    case "B":
      return { estado: "em_pagamento", prazo: "pagamento_online" };
    case "C":
      return { estado: "confirmada", prazo: "pagamento" };
  }
}
