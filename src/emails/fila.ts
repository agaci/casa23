import { eq } from "drizzle-orm";
import { definicoes, emails, hospedes, reservas } from "@/db/schema";
import type { Executor } from "@/motor/bd";

/** Emails ao hóspede (no idioma da reserva). */
export const EMAILS_HOSPEDE = [
  "pedido_recebido",
  "pedido_aceite",
  "pedido_recusado",
  "pedido_expirado",
  "reserva_confirmada",
  "pagamento_recebido",
  "chegada",
  "agradecimento",
] as const;
/** Emails ao proprietário (sempre em PT). */
export const EMAILS_PROPRIETARIO = [
  "prop_novo_pedido",
  "prop_nova_reserva",
  "prop_actualizar_airbnb",
  "prop_conflito",
  "prop_prazo_pedido",
  "prop_prazo_pagamento",
  "prop_siba",
] as const;

export type TipoEmailHospede = (typeof EMAILS_HOSPEDE)[number];
export type TipoEmailProprietario = (typeof EMAILS_PROPRIETARIO)[number];
export type TipoEmail = TipoEmailHospede | TipoEmailProprietario;

export function eDoProprietario(tipo: TipoEmail): tipo is TipoEmailProprietario {
  return (EMAILS_PROPRIETARIO as readonly string[]).includes(tipo);
}

/**
 * Põe emails na fila, dentro da transacção que os provoca (se a transacção falhar, não saem).
 * O conteúdo é montado no envio. (reserva, tipo) é único: repetir não duplica.
 * Sem email do hóspede ou do proprietário, esse email não entra na fila.
 */
export async function enfileirarEmails(ex: Executor, reservaId: string, tipos: TipoEmail[]): Promise<void> {
  if (tipos.length === 0) return;
  const [dados] = await ex
    .select({ email: hospedes.email, idioma: reservas.idioma })
    .from(reservas)
    .leftJoin(hospedes, eq(hospedes.id, reservas.hospedeId))
    .where(eq(reservas.id, reservaId));
  const [defs] = await ex.select({ email: definicoes.emailProprietario }).from(definicoes).where(eq(definicoes.id, 1));

  const linhas = tipos.flatMap((tipo) => {
    const prop = eDoProprietario(tipo);
    const destinatario = prop ? defs?.email : dados?.email;
    if (!destinatario) return [];
    return [{ reservaId, tipo, destinatario, idioma: prop ? ("pt" as const) : (dados?.idioma ?? "pt") }];
  });
  if (linhas.length) await ex.insert(emails).values(linhas).onConflictDoNothing();
}
