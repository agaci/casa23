// `pnpm marcadores`: lista o que ainda está por preencher no site.
// `pnpm marcadores --estrito`: termina com erro se houver algum (usar antes de publicar).

import pg from "pg";
import { casa } from "../src/content/casa.ts";
import { listarPendentes, type Pendente } from "../src/content/marcadores.ts";
import type { FotosGeradas } from "../src/content/fotos-esquema.ts";
import fotos from "../src/content/fotos.gerado.json" with { type: "json" };
import pt from "../messages/pt.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import es from "../messages/es.json" with { type: "json" };
import { loadDotEnv } from "./env.mts";

const pendentes = listarPendentes({ casa, mensagens: { pt, en, es }, fotos: fotos as FotosGeradas });

// Preços e dados de exemplo: na base de dados.
loadDotEnv();
const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
try {
  await cliente.connect();
  const { rows } = await cliente.query("select * from definicoes where id = 1");
  const defs = rows[0] as Record<string, unknown> | undefined;
  const bd: Pendente[] = [];
  const campos: [string, string][] = [
    ["preco_base_cent", "preços (preço base por noite)"],
    ["email_proprietario", "email do proprietário (avisos e Reply-To)"],
    ["whatsapp", "WhatsApp"],
    ["iban", "IBAN (pagamento)"],
    ["mbway", "número MB WAY (pagamento)"],
    ["morada", "morada exacta (só depois do pagamento)"],
    ["indicacoes_chegada", "indicações de chegada"],
    ["morada_mapa_url", "ligação do mapa para a morada"],
    ["rnal", "número RNAL (obrigatório antes de publicar)"],
    ["litigios_nome", "entidade de resolução alternativa de litígios"],
    ["litigios_url", "endereço da entidade de resolução de litígios"],
    ["titular_nome", "nome do titular (termos e privacidade)"],
    ["titular_nif", "NIF do titular"],
    ["titular_morada", "morada do titular"],
    ["distancia_praia", "distância à praia fluvial"],
    ["distancia_mertola", "distância a Mértola"],
  ];
  for (const [coluna, descricao] of campos) if (!defs || defs[coluna] == null) bd.push({ onde: "base de dados (definicoes)", oQue: descricao });
  if (defs?.exemplo) bd.push({ onde: "base de dados", oQue: "dados de exemplo carregados (pnpm db:exemplo --limpar)" });
  pendentes.push(...bd);
} catch {
  console.warn("Aviso: base de dados inacessível; os preços não foram verificados.");
  pendentes.push({ onde: "base de dados", oQue: "não verificada (inacessível)" });
} finally {
  await cliente.end().catch(() => {});
}

if (pendentes.length === 0) {
  console.log("Nada por preencher.");
} else {
  const porFicheiro = Map.groupBy(pendentes, (p) => p.onde);
  for (const [onde, lista] of porFicheiro) {
    console.log(`\n${onde} (${lista.length})`);
    for (const p of lista) console.log(`  - ${p.oQue}`);
  }
  console.log(`\nTotal: ${pendentes.length} por preencher. Ver também docs/06-por-preencher.md.`);
  if (process.argv.includes("--estrito")) process.exit(1);
}
