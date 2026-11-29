import "server-only";
import { headers } from "next/headers";

// Limite de pedidos de reserva por visitante (p): 5 por hora por endereço IP.
// Em memória (um só processo). O IP vem do cabeçalho IP_CABECALHO quando definido (produção, atrás do
// Cloudflare Tunnel: cf-connecting-ip, posto pela Cloudflare; a app não publica portas, por isso só lhe
// chegam pedidos pelo túnel). Sem IP_CABECALHO (desenvolvimento): X-Forwarded-For / X-Real-IP.

/** Configurável (LIMITE_RESERVAS_HORA) só para os testes de ponta a ponta, que fazem várias reservas seguidas. */
export const LIMITE_PEDIDOS = Number(process.env.LIMITE_RESERVAS_HORA) || 5;
const JANELA_MS = 60 * 60 * 1000;

const global = globalThis as unknown as { casa23Limites?: Map<string, number[]> };
const registos = (global.casa23Limites ??= new Map());

export async function ipDoPedido(): Promise<string> {
  const h = await headers();
  const cabecalho = process.env.IP_CABECALHO;
  if (cabecalho) return h.get(cabecalho)?.trim() || "desconhecido";
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconhecido";
}

/** Regista uma tentativa e diz se ainda está dentro do limite. */
export function dentroDoLimite(chave: string, agora = Date.now(), limite = LIMITE_PEDIDOS): boolean {
  const recentes = (registos.get(chave) ?? []).filter((t: number) => agora - t < JANELA_MS);
  if (recentes.length >= limite) {
    registos.set(chave, recentes);
    return false;
  }
  recentes.push(agora);
  registos.set(chave, recentes);
  return true;
}

/** Só para testes. */
export function limparLimites() {
  registos.clear();
}
