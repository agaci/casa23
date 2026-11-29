import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import pg from "pg";
import * as schema from "@/db/schema";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { criarBloqueio } from "@/motor/reservas";
import { rm } from "node:fs/promises";
import { criarProprietario } from "@/auth/utilizadores";
import { DIR_EMAILS_E2E, DONO, urlBdE2e } from "./bd-e2e";

// Corre depois de o servidor de testes arrancar (que cria a base casa23_e2e e aplica as migrações).
// Dados conhecidos: preços de teste e um período ocupado de 3 noites, daqui a 3 dias.
export default async function preparar() {
  const pool = new pg.Pool({ connectionString: urlBdE2e(), max: 2 });
  const bd = drizzle({ client: pool, schema });
  try {
    await bd.execute(
      sql`truncate emails, historico, pagamentos, ocupacoes, bloqueios, reservas, hospedes, epocas, precos_dia restart identity cascade`,
    );
    await bd.execute(sql`alter sequence reservas_codigo_seq restart`);
    await bd.execute(sql`delete from definicoes`);
    await bd.insert(schema.definicoes).values({
      id: 1,
      precoBaseCent: 9500,
      precoFimDeSemanaCent: 11000,
      limpezaCent: 3500,
      emailProprietario: "dono@example.com",
      iban: "PT50 0000 0000 0000 0000 0000 0",
      mbway: "910000000",
      morada: "Rua de Teste, 23",
      moradaMapaUrl: "https://mapa.exemplo/23",
      // Os mesmos valores que a migração 0008 põe na base do servidor.
      airbnbNota: 50,
      airbnbAvaliacoes: 23,
      airbnbFavorito: true,
      airbnbTop5: true,
      airbnbSuperhost: true,
    });
    await rm(DIR_EMAILS_E2E, { recursive: true, force: true });
    await bd.execute(sql`truncate utilizadores, avaliacoes restart identity cascade`);
    await criarProprietario(urlBdE2e(), DONO.email, "Dono de teste", DONO.palavraPasse);
    const hoje = diaEmLisboa();
    const r = await criarBloqueio(bd, { entrada: somarDias(hoje, 3), saida: somarDias(hoje, 6), motivo: "teste" });
    if (!r.ok) throw new Error("Não foi possível preparar a base de testes");
  } finally {
    await pool.end();
  }
}
