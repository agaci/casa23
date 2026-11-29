// `pnpm db:exemplo`: carrega preços e ocupações de EXEMPLO (valores das maquetas) na base de desenvolvimento,
// para ver o site com preços e dias riscados. `pnpm db:exemplo --limpar` retira-os.
// Tudo fica marcado com exemplo = true. Nunca substitui preços reais.

import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import pg from "pg";
import * as schema from "../src/db/schema.ts";
import { diaEmLisboa, partes, somarDias } from "../src/lib/datas.ts";
import { criarBloqueio } from "../src/motor/reservas.ts";
import { loadDotEnv } from "./env.mts";

loadDotEnv();
const url = new URL(process.env.DATABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
  console.error("Os dados de exemplo só podem ser carregados na base de dados local.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url.toString(), max: 2 });
const bd = drizzle({ client: pool, schema });
const { definicoes, epocas, precosDia, bloqueios } = schema;

async function limpar() {
  await bd.delete(bloqueios).where(eq(bloqueios.exemplo, true)); // as ocupações vão com eles (cascade)
  await bd.delete(epocas).where(eq(epocas.exemplo, true));
  await bd.delete(precosDia).where(eq(precosDia.exemplo, true));
  await bd
    .update(definicoes)
    .set({ precoBaseCent: null, precoFimDeSemanaCent: null, limpezaCent: null, exemplo: false })
    .where(and(eq(definicoes.id, 1), eq(definicoes.exemplo, true)));
}

async function carregar() {
  const [defs] = await bd.select().from(definicoes).where(eq(definicoes.id, 1));
  if (defs?.precoBaseCent != null && !defs.exemplo) {
    console.error("Já há preços reais definidos: os dados de exemplo não foram carregados.");
    process.exit(1);
  }
  await limpar();

  const hoje = diaEmLisboa();
  const [ano, mes] = partes(hoje);
  const verao = mes <= 9 ? ano : ano + 1;
  const natal = mes === 12 && hoje > `${ano}-12-26` ? ano + 1 : ano;

  // Valores das maquetas (Painel-Precos): exemplos, não os preços da casa.
  await bd.update(definicoes).set({ precoBaseCent: 9500, limpezaCent: 3500, exemplo: true }).where(eq(definicoes.id, 1));
  await bd.insert(epocas).values([
    { nome: "Verão (exemplo)", periodo: { inicio: `${verao}-06-01`, fim: `${verao}-09-16` }, precoNoiteCent: 11000, estadiaMinima: 3, exemplo: true },
    { nome: "Fim de ano (exemplo)", periodo: { inicio: `${natal}-12-26`, fim: `${natal + 1}-01-03` }, precoNoiteCent: 12000, estadiaMinima: 3, exemplo: true },
  ]);
  await bd.insert(precosDia).values([
    { dia: `${natal}-12-24`, precoCent: 10000, exemplo: true },
    { dia: `${natal}-12-25`, precoCent: 10000, exemplo: true },
  ]);

  // Dois períodos ocupados no próximo mês, para ver os dias riscados.
  for (const [de, ate] of [
    [9, 12],
    [22, 26],
  ] as const) {
    const r = await criarBloqueio(bd, { entrada: somarDias(hoje, de), saida: somarDias(hoje, ate), motivo: "Exemplo", exemplo: true });
    if (!r.ok) console.log(`Período ${somarDias(hoje, de)} → ${somarDias(hoje, ate)} já ocupado: ignorado.`);
  }
  console.log("Dados de exemplo carregados: 95 € por noite, limpeza 35 €, duas épocas, dois dias especiais e dois períodos ocupados.");
  console.log("Para retirar: pnpm db:exemplo --limpar");
}

try {
  if (process.argv.includes("--limpar")) {
    await limpar();
    console.log("Dados de exemplo retirados.");
  } else {
    await carregar();
  }
} finally {
  await pool.end();
}
