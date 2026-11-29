import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import pg from "pg";
import * as schema from "@/db/schema";
import type { Bd } from "@/motor/bd";

/**
 * Base de dados dos testes: a mesma instância PostgreSQL de desenvolvimento (porta 5433),
 * mas outra base, `casa23_test`, apagada e recriada em cada execução. Nunca toca na de desenvolvimento.
 */
export function urlBdTestes(): string {
  if (!process.env.DATABASE_URL) process.loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL!);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Testes só com base de dados local");
  url.pathname = "/casa23_test";
  return url.toString();
}

export function ligarBdTestes(): { bd: Bd; fechar: () => Promise<void> } {
  const pool = new pg.Pool({ connectionString: urlBdTestes(), max: 6 });
  return { bd: drizzle({ client: pool, schema }), fechar: () => pool.end() };
}

/** Esvazia as tabelas de dados e repõe as definições propostas, com preços de teste. */
export async function limpar(bd: Bd, precos = { base: 9500, fimDeSemana: 11000, limpeza: 3500 }) {
  await bd.execute(
    sql`truncate emails, historico, pagamentos, ocupacoes, eventos_airbnb, sincronizacoes, bloqueios, reservas, hospedes, epocas, precos_dia restart identity cascade`,
  );
  await bd.execute(sql`alter sequence reservas_codigo_seq restart`);
  await bd.execute(sql`delete from definicoes`);
  await bd.insert(schema.definicoes).values({
    id: 1,
    precoBaseCent: precos.base,
    precoFimDeSemanaCent: precos.fimDeSemana,
    limpezaCent: precos.limpeza,
  });
}
