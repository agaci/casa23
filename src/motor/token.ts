import { createHash, createHmac } from "node:crypto";

// Token secreto da página da reserva: derivado do identificador da reserva com a chave do servidor
// (HMAC-SHA-256, 256 bits). Não é guardado: a base de dados só tem a impressão SHA-256, e o token pode
// ser recriado para cada email. Mudar SEGREDO_TOKENS invalida todas as ligações já enviadas.

export function segredoTokens(): string {
  const s = process.env.SEGREDO_TOKENS;
  if (!s || s.length < 32) throw new Error("SEGREDO_TOKENS em falta ou curto (mínimo 32 caracteres)");
  return s;
}

export function tokenDaReserva(reservaId: string, segredo: string = segredoTokens()): string {
  return createHmac("sha256", segredo).update(`reserva:${reservaId}`).digest("base64url");
}

/** O que se guarda na base de dados: só a impressão SHA-256 do token. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
