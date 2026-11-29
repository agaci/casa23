import { connection } from "next/server";
import { databaseIsUp } from "@/db";

// Estado da aplicação para vigilância externa. Sem dados pessoais nem configuração.
export async function GET() {
  await connection(); // nunca pré-gerado na compilação: verifica a cada pedido
  const database = await databaseIsUp();
  const ok = database;
  return Response.json(
    { status: ok ? "ok" : "error", database: database ? "ok" : "error" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
