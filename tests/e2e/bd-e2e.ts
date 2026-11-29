import path from "node:path";
import { Secret, TOTP } from "otpauth";

/** Base de dados do servidor dos testes de ponta a ponta (nunca a de desenvolvimento). */
export function urlBdE2e(): string {
  if (!process.env.DATABASE_URL) process.loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL!);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Testes só com base de dados local");
  url.pathname = "/casa23_e2e";
  return url.toString();
}

/** Pasta onde o servidor dos testes guarda os emails (nenhum sai). */
export const DIR_EMAILS_E2E = path.resolve(".data/emails-e2e");

/** Sessão do painel guardada pelo painel.setup.ts (cookies), e a chave TOTP do utilizador de testes. */
export const SESSAO_PAINEL = path.resolve(".data/tmp/sessao-painel.json");
export const CHAVE_TOTP = path.resolve(".data/tmp/totp-painel.txt");
export const DONO = { email: "dono-painel@example.com", palavraPasse: "palavra-passe-dos-testes-23" };

/** Código TOTP actual (o mesmo que a aplicação de autenticação mostraria). */
export function codigoTotp(segredo: string): string {
  return new TOTP({ secret: Secret.fromBase32(segredo), digits: 6, period: 30 }).generate();
}
