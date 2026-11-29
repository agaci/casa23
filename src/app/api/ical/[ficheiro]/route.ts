import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { exportarCalendario } from "@/airbnb/exportar";
import { db } from "@/db";
import { lerDefinicoes } from "@/motor/bd";

// Calendário da Casa 23 para o Airbnb importar: /api/ical/{segredo}.ics. Sem dados pessoais.
// O segredo é regenerável nas Definições (a ligação antiga deixa de funcionar).

export async function GET(_pedido: Request, { params }: RouteContext<"/api/ical/[ficheiro]">) {
  await connection();
  const { ficheiro } = await params;
  const segredo = ficheiro.replace(/\.ics$/, "");
  const bd = db();
  const defs = await lerDefinicoes(bd);
  const certo = defs.icalSegredo;
  const a = Buffer.from(segredo);
  const b = Buffer.from(certo ?? "");
  if (!certo || a.length !== b.length || !timingSafeEqual(a, b)) return new Response("Não encontrado", { status: 404 });
  return new Response(await exportarCalendario(bd), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
