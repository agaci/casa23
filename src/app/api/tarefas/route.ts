import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { db } from "@/db";
import { correrTarefas } from "@/tarefas/correr";

// Rota interna das tarefas agendadas, chamada de 5 em 5 minutos pelo worker (mesma imagem).
// Só responde com a chave TAREFAS_SEGREDO (Authorization: Bearer …). Nunca exposta ao público pelo nginx.

function autorizado(pedido: Request): boolean {
  const segredo = process.env.TAREFAS_SEGREDO;
  if (!segredo || segredo.length < 32) return false;
  const dado = (pedido.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const a = Buffer.from(dado);
  const b = Buffer.from(segredo);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Pedido vindo de fora pela Cloudflare (que acrescenta sempre cf-ray; o worker fala directamente com a app). */
const deFora = (pedido: Request) => pedido.headers.has("cf-ray") || pedido.headers.has("cf-connecting-ip");

export async function POST(pedido: Request) {
  await connection();
  // Sem nginx à frente para a bloquear: de fora, a rota nem existe.
  if (deFora(pedido)) return new Response(null, { status: 404 });
  if (!autorizado(pedido)) return new Response("Não autorizado", { status: 401 });
  const relatorio = await correrTarefas(db());
  return Response.json(relatorio, { headers: { "cache-control": "no-store" } });
}
