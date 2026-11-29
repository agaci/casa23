// Gestão de utilizadores do painel (no servidor; não há registo público).
//   pnpm admin:criar <email> "<nome>"   cria o proprietário (pede a palavra-passe; mínimo 12 caracteres)
//   pnpm admin:repor-2fa <email>         desliga o segundo factor (telemóvel perdido e sem códigos de recuperação)
// A palavra-passe também pode vir de CASA23_PALAVRA_PASSE (testes automáticos).

import { createInterface } from "node:readline/promises";
import { criarProprietario, reporDoisFactores } from "../src/auth/utilizadores.ts";
import { loadDotEnv } from "./env.mts";

loadDotEnv();

async function perguntar(texto: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(texto);
  } finally {
    rl.close();
  }
}

const [comando, email, nome] = process.argv.slice(2);
const url = process.env.DATABASE_URL!;
try {
  if (comando === "criar") {
    if (!email || !nome) throw new Error('Uso: pnpm admin:criar <email> "<nome>"');
    const palavraPasse = process.env.CASA23_PALAVRA_PASSE ?? (await perguntar("Palavra-passe (mínimo 12 caracteres): "));
    await criarProprietario(url, email, nome, palavraPasse);
    console.log(`Utilizador ${email} criado. No primeiro login, o painel pede para activar o segundo factor.`);
  } else if (comando === "repor-2fa") {
    if (!email) throw new Error("Uso: pnpm admin:repor-2fa <email>");
    await reporDoisFactores(url, email);
    console.log(`Segundo factor desligado e sessões terminadas para ${email}. No próximo login volta a ser pedido.`);
  } else if (comando) {
    throw new Error("Comandos: criar, repor-2fa");
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
