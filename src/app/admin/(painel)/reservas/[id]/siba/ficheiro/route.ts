import { gerarDat } from "@/checkin/bd";
import { db } from "@/db";
import { exigirProprietario } from "@/servidor/sessao";

// Ficheiro .DAT ("Carregamento de Ficheiros" no portal do SIBA) com os boletins de uma reserva.
// POST (gera um número de série novo de cada vez); só o proprietário. Nunca fica em cache.

export async function POST(_pedido: Request, { params }: RouteContext<"/admin/reservas/[id]/siba/ficheiro">) {
  await exigirProprietario();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Não encontrado", { status: 404 });
  const r = await gerarDat(db(), id);
  if (!r.ok) {
    const motivo = {
      sem_unidade: "Faltam os dados da unidade (Definições › SIBA).",
      sem_boletins: "Não há boletins de hóspedes estrangeiros nesta reserva.",
      antes_do_dia: "Ainda não chegou o dia de entrada: o SIBA não aceita registos antes de o hóspede entrar.",
    }[r.erro];
    return new Response(motivo, { status: 409, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  return new Response(new Uint8Array(r.conteudo), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${r.nome}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
