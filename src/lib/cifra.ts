import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Cifra dos dados do check-in (boletins do SIBA): AES-256-GCM com a chave SIBA_CHAVE (32 bytes, base64url),
// que vive só no .env do servidor — nunca na base de dados nem nas cópias de segurança.
// Formato: "v1." + base64url(iv[12] | etiqueta[16] | texto cifrado). O `contexto` (ex.: "checkin:<reserva>")
// entra como dados autenticados: um texto cifrado copiado para outra reserva não se decifra.

const VERSAO = "v1.";

function chave(): Buffer {
  const valor = process.env.SIBA_CHAVE;
  if (!valor) throw new Error("Falta SIBA_CHAVE (chave de cifra dos dados do check-in)");
  const k = Buffer.from(valor, "base64url");
  if (k.length !== 32) throw new Error("SIBA_CHAVE tem de ter 32 bytes (base64url)");
  return k;
}

export function cifrar(texto: string, contexto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(), iv);
  c.setAAD(Buffer.from(contexto, "utf8"));
  const cifrado = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return VERSAO + Buffer.concat([iv, c.getAuthTag(), cifrado]).toString("base64url");
}

/** Lança se o texto foi alterado, se a chave não é a certa ou se o contexto não corresponde. */
export function decifrar(guardado: string, contexto: string): string {
  if (!guardado.startsWith(VERSAO)) throw new Error("Formato de cifra desconhecido");
  const bruto = Buffer.from(guardado.slice(VERSAO.length), "base64url");
  if (bruto.length < 29) throw new Error("Texto cifrado inválido");
  const d = createDecipheriv("aes-256-gcm", chave(), bruto.subarray(0, 12));
  d.setAAD(Buffer.from(contexto, "utf8"));
  d.setAuthTag(bruto.subarray(12, 28));
  return Buffer.concat([d.update(bruto.subarray(28)), d.final()]).toString("utf8");
}
