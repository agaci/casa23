import { appendFileSync, copyFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

/**
 * Carrega o .env; na primeira vez cria-o a partir do .env.example.
 * Gera os segredos locais que faltem (nunca vão para o Git: o .env está no .gitignore).
 */
export function loadDotEnv(): void {
  // No servidor (Docker), a configuração vem do ambiente do contentor e não há .env: não criar nem gerar nada.
  if (!existsSync(".env") && process.env.DATABASE_URL) return;
  if (!existsSync(".env")) {
    copyFileSync(".env.example", ".env");
    console.log("[casa23] Criado .env a partir de .env.example");
  }
  process.loadEnvFile(".env");
  if (!process.env.BETTER_AUTH_SECRET) {
    const segredo = randomBytes(32).toString("base64url");
    appendFileSync(".env", `
# Gerado automaticamente: chave das sessões do painel (não partilhar)
BETTER_AUTH_SECRET=${segredo}
`);
    process.env.BETTER_AUTH_SECRET = segredo;
    console.log("[casa23] Gerado BETTER_AUTH_SECRET no .env");
  }
  if (!process.env.TAREFAS_SEGREDO) {
    const segredo = randomBytes(32).toString("base64url");
    appendFileSync(".env", `
# Gerado automaticamente: chave da rota interna das tarefas agendadas (não partilhar)
TAREFAS_SEGREDO=${segredo}
`);
    process.env.TAREFAS_SEGREDO = segredo;
    console.log("[casa23] Gerado TAREFAS_SEGREDO no .env");
  }
  if (!process.env.SEGREDO_TOKENS) {
    const segredo = randomBytes(32).toString("base64url");
    appendFileSync(".env", `\n# Gerado automaticamente: chave das ligações das reservas (não partilhar)\nSEGREDO_TOKENS=${segredo}\n`);
    process.env.SEGREDO_TOKENS = segredo;
    console.log("[casa23] Gerado SEGREDO_TOKENS no .env");
  }
  if (!process.env.SIBA_CHAVE) {
    const chave = randomBytes(32).toString("base64url");
    appendFileSync(
      ".env",
      `\n# Gerado automaticamente: chave de cifra dos dados do check-in (SIBA). Guardar à parte das cópias:\n# sem ela, os dados cifrados não se recuperam.\nSIBA_CHAVE=${chave}\n`,
    );
    process.env.SIBA_CHAVE = chave;
    console.log("[casa23] Gerado SIBA_CHAVE no .env");
  }
}
