import { sql } from "drizzle-orm";
import { diaEmLisboa, somarMeses } from "@/lib/datas";
import { lerDefinicoes, type Bd } from "@/motor/bd";

// Conservação dos dados das reservas (política de privacidade), com prazos em Definições (p):
//  - contactos (email, telemóvel), mensagens, notas e destinatários dos emails: apagados N anos depois da saída;
//  - nome e país do hóspede: apagados M anos depois da saída (o resto da reserva — datas, valores, n.º de
//    factura — não identifica ninguém e fica para a contabilidade).
// Um hóspede só perde os dados quando a última das suas reservas passa o prazo.

export const APAGADO = "(apagado)";

export type RelatorioConservacao = { contactos: number; nomes: number };

export async function aplicarConservacao(bd: Bd, agora = new Date()): Promise<RelatorioConservacao> {
  const defs = await lerDefinicoes(bd);
  const hoje = diaEmLisboa(agora);
  const limiteContactos = somarMeses(hoje, -12 * defs.conservarContactosAnos);
  const limiteNomes = somarMeses(hoje, -12 * defs.conservarFacturacaoAnos);

  // Hóspedes cuja última saída é anterior ao limite.
  const antigos = (limite: string) => sql`(
    select r.hospede_id from reservas r where r.hospede_id is not null
    group by r.hospede_id having max(r.saida) <= ${limite}::date
  )`;

  const contactos = await bd.execute(sql`
    update hospedes set email = null, telemovel = null
    where id in ${antigos(limiteContactos)} and (email is not null or telemovel is not null)`);
  await bd.execute(sql`
    update reservas set mensagem = null, notas = null
    where saida <= ${limiteContactos}::date and (mensagem is not null or notas is not null)`);
  await bd.execute(sql`
    update emails set destinatario = ${APAGADO}
    from reservas where emails.reserva_id = reservas.id
      and reservas.saida <= ${limiteContactos}::date and emails.destinatario <> ${APAGADO}`);

  const nomes = await bd.execute(sql`
    update hospedes set nome = ${APAGADO}, pais = null
    where id in ${antigos(limiteNomes)} and nome <> ${APAGADO}`);

  return { contactos: contactos.rowCount ?? 0, nomes: nomes.rowCount ?? 0 };
}
