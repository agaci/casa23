import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/auth";

// API da autenticação (login, segundo factor, sessão). Sem registo público.
export async function GET(pedido: Request) {
  return toNextJsHandler(auth()).GET(pedido);
}

export async function POST(pedido: Request) {
  return toNextJsHandler(auth()).POST(pedido);
}
