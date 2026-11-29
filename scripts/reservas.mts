// `pnpm reservas`: gerir reservas na base LOCAL enquanto o painel (fase 4) não existe.
//   pnpm reservas                     lista as reservas
//   pnpm reservas aceitar C23-0001     aceita um pedido (pendente → confirmada, por pagar)
//   pnpm reservas recusar C23-0001     recusa um pedido (liberta as datas)
//   pnpm reservas pago C23-0001 [meio] marca como paga (por omissão: transferencia)
//   pnpm reservas cancelar C23-0001    cancela (liberta as datas)
//   pnpm reservas emails               envia os emails pendentes (em desenvolvimento: para .data/emails)
//   pnpm reservas definir campo valor  preenche um dado das definições (email_proprietario, whatsapp, iban, mbway, morada, indicacoes_chegada, morada_mapa_url)

import { drizzle } from "drizzle-orm/node-postgres";
import { desc, eq, sql } from "drizzle-orm";
import pg from "pg";
import * as schema from "../src/db/schema.ts";
import { enviarPendentes } from "../src/emails/envio.ts";
import { caminhoReserva } from "../src/i18n/caminhos.ts";
import { registarPagamento, transitarReserva } from "../src/motor/reservas.ts";
import { tokenDaReserva } from "../src/motor/token.ts";
import { loadDotEnv } from "./env.mts";

loadDotEnv();
const url = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
  console.error("Este comando só funciona com a base de dados local (o painel chega na fase 4).");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url.toString(), max: 2 });
const bd = drizzle({ client: pool, schema });
const { reservas, definicoes } = schema;
const [comando, alvo, extra] = process.argv.slice(2);

async function porCodigo(codigo: string | undefined) {
  if (!codigo) throw new Error("Falta o código da reserva (ex.: C23-0001)");
  const [r] = await bd.select().from(reservas).where(eq(reservas.codigo, codigo.toUpperCase()));
  if (!r) throw new Error(`Reserva ${codigo} não encontrada`);
  return r;
}

async function enviar() {
  const n = await enviarPendentes(bd);
  if (n) console.log(`${n} email(s) enviado(s) (${process.env.EMAIL_TRANSPORTE === "resend" ? "Resend" : "ficheiros em " + (process.env.EMAIL_DIR || ".data/emails")}).`);
}

try {
  switch (comando) {
    case undefined:
    case "listar": {
      const lista = await bd.select().from(reservas).orderBy(desc(reservas.criadaEm)).limit(30);
      if (!lista.length) console.log("Sem reservas.");
      for (const r of lista) {
        const ligacao = (process.env.SITE_URL ?? "") + caminhoReserva(r.idioma, tokenDaReserva(r.id));
        console.log(
          `${r.codigo}  ${r.entrada} → ${r.saida}  ${r.hospedes}p  ${r.estado}${r.estado === "confirmada" ? ` (${r.estadoPagamento})` : ""}  ${r.totalCent === null ? "" : (r.totalCent / 100).toFixed(2) + " €"}\n         ${ligacao}`,
        );
      }
      break;
    }
    case "aceitar":
    case "recusar":
    case "cancelar": {
      const r = await porCodigo(alvo);
      const para = comando === "aceitar" ? "confirmada" : comando === "recusar" ? "recusada" : "cancelada";
      const res = await transitarReserva(bd, r.id, para);
      console.log(res.ok ? `${r.codigo}: ${r.estado} → ${para}` : `${r.codigo}: não foi possível (${res.erro})`);
      await enviar();
      break;
    }
    case "pago": {
      const r = await porCodigo(alvo);
      const res = await registarPagamento(bd, r.id, { meio: extra ?? "transferencia" });
      console.log(res.ok ? `${r.codigo}: paga` : `${r.codigo}: não foi possível (${res.erro})`);
      await enviar();
      break;
    }
    case "emails":
      await enviar();
      break;
    case "definir": {
      const colunas: Record<string, keyof typeof definicoes.$inferInsert> = {
        email_proprietario: "emailProprietario",
        whatsapp: "whatsapp",
        iban: "iban",
        mbway: "mbway",
        morada: "morada",
        indicacoes_chegada: "indicacoesChegada",
        morada_mapa_url: "moradaMapaUrl",
        rnal: "rnal",
        litigios_nome: "litigiosNome",
        litigios_url: "litigiosUrl",
      };
      const coluna = colunas[alvo ?? ""];
      if (!coluna) throw new Error(`Campo desconhecido. Campos: ${Object.keys(colunas).join(", ")}`);
      await bd.update(definicoes).set({ [coluna]: extra ?? null, actualizadoEm: sql`now()` }).where(eq(definicoes.id, 1));
      console.log(`${alvo} ${extra ? "definido" : "apagado"}.`);
      break;
    }
    default:
      console.error("Comando desconhecido. Ver o início de scripts/reservas.mts.");
      process.exitCode = 1;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
